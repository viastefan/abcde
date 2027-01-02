import SwiftUI

// Nicht angetreten (Stefan, 31.12.2026, 10:48): was mit einem geplanten Einsatz passiert, den niemand startet.
//   Rot   ohne Absage nicht gekommen (ab 20 Minuten nach Beginn), die Leitung entscheidet.
//   Gelb  mit Ansage: abgesagt, krank oder Urlaub, „ausstehend" oder „genehmigt".
// Server: `GET/PATCH api/ausfall` (lib/ausfall.ts). Kennt der Server den Weg noch nicht, rechnet die App den Stand aus dem Plan selbst;
// dann ist alles zu sehen, nur entscheiden lässt sich noch nichts.

// MARK: - Farben und Schild

/// Eine Sprache für alles, was wichtig ist (Stefan, 31.12.2026, 11:20): Rot = Risiko, Gelb = dringend oder mit Ansage,
/// Grün = erledigt, Blau = freigegeben.
enum TagTone: Equatable {
    case red, yellow, green, blue
    var fill: Color {
        switch self {
        case .red: return Color(light: 0xFBE1DE, dark: 0x4A1A16)
        case .yellow: return Color(light: 0xFFEBAE, dark: 0x4A3B0F)
        case .green: return Color(light: 0xD9F3E0, dark: 0x173B22)
        case .blue: return Palette.calm.opacity(0.16)
        }
    }
    var ink: Color {
        switch self {
        case .red: return Color(light: 0xB42318, dark: 0xFFB4AB)
        case .yellow: return Color(light: 0x6B4B00, dark: 0xFFDB7A)
        case .green: return Color(light: 0x176B34, dark: 0x8FE3A8)
        case .blue: return Color(light: 0x1557B0, dark: 0xA9CCFB)
        }
    }
    /// Grund einer ganzen Karte.
    var ground: Color {
        switch self {
        case .red: return Color(light: 0xD92D20, dark: 0xA3241A)
        case .yellow: return Color(light: 0xFFF1C7, dark: 0x3A2F10)
        case .green: return Color(light: 0xE7F7EB, dark: 0x14301D)
        case .blue: return Palette.calm
        }
    }
    /// Zarter Grund einer Zeile im Plan.
    var wash: Color {
        switch self {
        case .red: return Color(light: 0xFDECEA, dark: 0x34150F)
        case .yellow: return Color(light: 0xFFF6DC, dark: 0x2E2610)
        case .green: return Color(light: 0xEEF9F1, dark: 0x122619)
        case .blue: return Palette.calm.opacity(0.10)
        }
    }
}

/// Das kleine runde Schild mit einem Wort. Überall dasselbe.
struct StateTag: View {
    let text: String
    let tone: TagTone
    /// Auf einer vollen roten Fläche: weiß auf durchsichtigem Weiß.
    var onFull = false
    var body: some View {
        Text(text).font(.pt(14, .semibold)).lineLimit(1).fixedSize()
            .foregroundStyle(onFull ? Color.white : tone.ink)
            .padding(.horizontal, 9).frame(height: 22)
            .background(onFull ? Color.white.opacity(0.22) : tone.fill, in: Capsule())
    }
}

// MARK: - Modell

struct AusfallItem: Decodable, Identifiable, Equatable {
    struct Ask: Decodable, Equatable { var type: String; var id: String }
    var id: String
    var email: String
    var name: String
    var date: String
    var startTime: String
    var endTime: String?
    var site: String
    /// ohne | absage | krank | abwesend | tausch
    var art: String
    /// offen | genehmigt | abgelehnt
    var status: String?
    var saidAt: String?
    var note: String?
    /// kommt | ersatz | entschuldigt | unentschuldigt
    var decision: String?
    var comesAt: String?
    var toName: String?
    var byName: String?
    var at: String?
    /// wartet | fehlt | kommt | angesagt
    var state: String
    var open: Bool?
    var planned: Bool?
    var ask: Ask?

    var missing: Bool { state == "fehlt" }
    var said: Bool { state == "angesagt" || state == "kommt" }
    var tone: TagTone { missing ? .red : .yellow }
    var needsMe: Bool { self.open ?? false }
    var isToday: Bool { date == Fmt.dayKey(Date()) }

    /// Minuten seit dem geplanten Beginn.
    func late(_ now: Date) -> Int {
        guard let d = Fmt.date(fromDayKey: date), let m = ShiftCard.minutes(startTime) else { return 0 }
        return max(0, Int(now.timeIntervalSince(Calendar.current.startOfDay(for: d).addingTimeInterval(Double(m) * 60)) / 60))
    }

    /// Das Wort auf dem Schild.
    @MainActor var tag: String {
        if state == "kommt" { return T("Kommt um %@", comesAt ?? "") }
        if missing {
            if decision == "ersatz", let to = toName { return T("%@ springt ein", first(to)) }
            return decision == "unentschuldigt" ? T("Unentschuldigt") : T("Nicht angetreten")
        }
        if decision == "entschuldigt" { return T("Entschuldigt") }
        return status == "genehmigt" ? T("Mit Ansage, genehmigt") : T("Mit Ansage, ausstehend")
    }

    /// Was die Person gesagt hat.
    @MainActor var reason: String {
        switch art {
        case "krank": return T("Krank gemeldet")
        case "absage": return T("Abgesagt")
        case "abwesend": return T("Abwesend")
        case "tausch": return T("Tausch angeboten")
        default: return state == "kommt" ? T("Kommt später") : T("Ohne Absage")
        }
    }
    private func first(_ n: String) -> String { n.components(separatedBy: " ").first ?? n }
}

private struct AusfallResponse: Decodable { var items: LossyList<AusfallItem>? }

/// Der Stand für die ganze App: Heute, Plan und Einsatz lesen dieselbe Liste.
@MainActor
final class AusfallStore: ObservableObject {
    static let shared = AusfallStore()
    @Published private(set) var items: [AusfallItem] = []
    /// Der Server kennt den Weg: dann lässt sich entscheiden.
    @Published private(set) var known = false
    private let api = APIClient.shared
    private var team: [OverviewMember] = []

    func item(_ e: ScheduleEntry, _ email: String?) -> AusfallItem? {
        let mail = (email ?? e.userEmail ?? AppState.current?.me?.email ?? "").lowercased()
        return items.first { $0.id == e.id && $0.email == mail && $0.state != "wartet" }
    }

    func load(_ state: AppState, overview: [OverviewMember]? = nil) async {
        if let overview { team = overview }
        do {
            let r: AusfallResponse = try await api.get("api/ausfall")
            known = true
            // Mitarbeitersicht (02.01.2027): wer sonst gefehlt oder abgesagt hat, steht hier nicht, nur das Eigene.
            let all = r.items?.items ?? [], mail = (state.me?.email ?? "").lowercased()
            set(state.lens == .admin ? all : all.filter { $0.email.lowercased() == mail })
        } catch {
            guard case APIError.http(404) = error else {
                if case APIError.server(_, _, 404) = error {} else { return }
                known = false; set(Self.local(state, team)); return
            }
            known = false
            set(Self.local(state, team))
        }
    }
    private func set(_ list: [AusfallItem]) { if list != items { withAnimation(.schifta) { items = list } } }

    @discardableResult
    func decide(_ i: AusfallItem, _ body: [String: Any], _ state: AppState) async throws -> Bool {
        _ = try await api.raw("PATCH", "api/ausfall", body: body.merging(["id": i.id, "email": i.email]) { a, _ in a })
        await load(state)
        return true
    }
    /// Absage, Krankmeldung oder Urlaub: dieselben Wege wie sonst auch.
    func answer(_ i: AusfallItem, _ yes: Bool, _ state: AppState) async throws {
        guard let ask = i.ask else { return }
        let d = yes ? "genehmigt" : "abgelehnt"
        if ask.type == "absence" { _ = try await api.raw("PATCH", "api/absences", body: ["action": "decide", "id": ask.id, "decision": d]) }
        else { _ = try await api.raw("PATCH", "api/schedule/request", body: ["id": i.id, "email": i.email, "decision": d]) }
        await load(state)
    }

    /// Ohne den Server: der eigene Plan mit den eigenen Schichten, für die Leitung dazu die heutige Übersicht des Teams.
    private static func local(_ state: AppState, _ overview: [OverviewMember]) -> [AusfallItem] {
        let today = Fmt.dayKey(Date()), now = Date(), me = (state.me?.email ?? "").lowercased()
        var out: [AusfallItem] = []
        func add(_ id: String, _ email: String, _ name: String, _ site: String, _ from: String, _ to: String?, _ q: ShiftRequestInfo?, worked: [(Date, Date)], cover: String? = nil) {
            guard let a = ShiftCard.minutes(from) else { return }
            let start = Calendar.current.startOfDay(for: now).addingTimeInterval(Double(a) * 60)
            var end = start.addingTimeInterval(4 * 3600)
            if let b = ShiftCard.minutes(to) { end = Calendar.current.startOfDay(for: now).addingTimeInterval(Double(b > a ? b : b + 1440) * 60) }
            if worked.contains(where: { ($0.0 >= start.addingTimeInterval(-3600) && $0.0 < end) || ($0.0 < start && $0.1 > start.addingTimeInterval(300)) }) { return }
            var i = AusfallItem(id: id, email: email, name: name, date: today, startTime: from, endTime: to, site: site, art: "ohne", state: "fehlt", open: true, planned: true)
            if q?.kind == "absage", q?.status == "offen" { i.art = "absage"; i.status = "offen"; i.state = "angesagt"; i.note = q?.note }
            else if now.timeIntervalSince(max(start, ISODate.parse(cover).map { $0.addingTimeInterval(1800) } ?? start)) < 20 * 60 { return }
            out.append(i)
        }
        let mine = state.shifts.compactMap { s -> (Date, Date)? in s.startDate.map { ($0, s.endDate ?? now) } }
        for e in state.schedule where e.date == today {
            add(e.id, me, state.me?.name ?? "", (e.label ?? e.title ?? ""), e.startTime ?? "", e.endTime, e.request, worked: mine, cover: e.coverAt)
        }
        if state.lens == .admin {
            for m in overview where m.id != me && m.active == nil {
                let worked = (m.todayShifts?.items ?? []).compactMap { s -> (Date, Date)? in ISODate.parse(s.startAt).map { ($0, ISODate.parse(s.endAt) ?? now) } }
                for (n, p) in (m.todayPlan?.items ?? []).enumerated() { add("\(m.id)#\(n)", m.id, m.displayName, p.label ?? p.title ?? "", p.startTime ?? "", p.endTime, nil, worked: worked) }
            }
        }
        return out
    }
}

// MARK: - Heute, für die Leitung

/// Wer heute fehlt (rot) und wer sich abgemeldet hat (gelb). Ohne Vorfall unsichtbar.
struct AusfallToday: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = AusfallStore.shared
    let overview: [OverviewMember]
    @State private var shown: AusfallItem?
    @State private var all = false

    private var others: [AusfallItem] { let me = (state.me?.email ?? "").lowercased(); return store.items.filter { $0.email != me } }
    private var red: [AusfallItem] { others.filter { $0.isToday && $0.missing && $0.needsMe } }
    /// Gelb: alles, was noch auf ein Ja wartet, und wer heute später kommt.
    private var yellow: [AusfallItem] { others.filter { $0.said && ($0.needsMe || ($0.isToday && $0.state == "kommt")) } }
    private var older: [AusfallItem] { others.filter { !$0.isToday && $0.missing && $0.needsMe } }

    var body: some View {
        VStack(spacing: 10) {
            if !red.isEmpty { MissingCard(items: red) { shown = $0 } }
            ForEach(yellow.prefix(3)) { i in SaidCard(item: i) { shown = i } }
            // Mehr als drei: der Rest steht in der Liste, statt still zu fehlen.
            if yellow.count > 3 {
                Button { Haptics.tap(); all = true } label: {
                    Text(T("und %d weitere", yellow.count - 3)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
            if !older.isEmpty {
                Button { Haptics.tap(); all = true } label: {
                    HStack(spacing: 10) {
                        StateTag(text: "\(older.count)", tone: .red)
                        Text(older.count == 1 ? T("Eine frühere Schicht ist noch offen") : T("Frühere Schichten sind noch offen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14).frame(minHeight: 48).background(TagTone.red.wash, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
        .animation(.schifta, value: store.items)
        .sheet(item: $shown) { i in AusfallSheet(item: i).environmentObject(state).schiftaSheet() }
        .sheet(isPresented: $all) { AusfallList().environmentObject(state).fittedSheet() }
    }
}

/// Der rote Behälter: wer, wo, seit wann. Mehrere stehen in einer Karte untereinander.
struct MissingCard: View {
    let items: [AusfallItem]
    let open: (AusfallItem) -> Void

    var body: some View {
        TimelineView(.everyMinute) { c in
            VStack(alignment: .leading, spacing: 14) {
                if items.count > 1 { Text(T("%d sind nicht da", items.count)).font(.pt(20, .bold)).tracking(-0.4).foregroundStyle(.white) }
                ForEach(items) { i in
                    Button { Haptics.tap(); open(i) } label: { row(i, c.date) }.buttonStyle(PressStyle())
                }
                if let one = items.first, items.count == 1 {
                    Button { Haptics.tap(); open(one) } label: {
                        Text(T("Entscheiden")).font(.pt(17, .semibold)).foregroundStyle(Color(hex: 0xB42318))
                            .frame(maxWidth: .infinity, minHeight: 46).background(.white, in: Capsule()).contentShape(Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background(LinearGradient(colors: [Color(hex: 0xE5382A), Color(hex: 0xB42318)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous))
        }
    }

    private func row(_ i: AusfallItem, _ now: Date) -> some View {
        HStack(spacing: 12) {
            Avatar(name: i.name, size: 48, email: i.email, opens: false, live: false)
            VStack(alignment: .leading, spacing: 2) {
                Text(T("%@ fehlt", i.name.components(separatedBy: " ").first ?? i.name)).font(.pt(19, .bold)).tracking(-0.3).foregroundStyle(.white)
                Text([i.site, T("ab %@", i.startTime)].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).foregroundStyle(.white.opacity(0.86))
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 6)
            VStack(alignment: .trailing, spacing: 0) {
                Text(ShiftCard.brief(i.late(now))).font(.pt(17, .bold)).monospacedDigit().contentTransition(.numericText())
                Text(T("zu spät")).font(.pt(14, .medium)).opacity(0.86)
            }
            .foregroundStyle(.white).lineLimit(1).fixedSize()
        }
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Der gelbe Behälter: jemand hat sich gemeldet.
struct SaidCard: View {
    let item: AusfallItem
    let open: () -> Void
    var body: some View {
        Button { Haptics.tap(); open() } label: {
            HStack(spacing: 12) {
                Avatar(name: item.name, size: 44, email: item.email, opens: false, live: false)
                VStack(alignment: .leading, spacing: 5) {
                    StateTag(text: item.tag, tone: .yellow)
                    Text("\(item.name.components(separatedBy: " ").first ?? item.name), \(item.site)").font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                    Text([item.reason, item.isToday ? T("heute") : Fmt.date(fromDayKey: item.date).map { Fmt.dayShort($0) } ?? "", T("ab %@", item.startTime)].filter { !$0.isEmpty }.joined(separator: ", "))
                        .font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading)
            .background(TagTone.yellow.ground, in: RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Entscheiden

struct AusfallSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @ObservedObject private var store = AusfallStore.shared
    let item: AusfallItem

    private enum Way: String { case ersatz, kommt, entschuldigt, unentschuldigt }
    struct Cover: Decodable, Identifiable, Equatable { var email: String; var name: String; var reasons: [String]?; var id: String { email } }
    private struct Covers: Decodable { var people: LossyList<Cover>? }
    private struct Card: Decodable { struct C: Decodable { var phone: String? }; var card: C? }

    @State private var way: Way?
    @State private var cover: [Cover]?
    @State private var to: String?
    @State private var comes = Date()
    @State private var busy = false
    @State private var error: String?
    @State private var phone: URL?
    @State private var chat: ChatPerson?
    @State private var height: CGFloat = 520

    private var now: AusfallItem { store.items.first { $0.id == item.id && $0.email == item.email } ?? item }
    private var name: String { item.name.components(separatedBy: " ").first ?? item.name }
    private var ready: Bool { switch way { case nil: return false; case .ersatz: return to != nil; default: return true } }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 20) {
                head
                reach
                if let n = now.note, !n.isEmpty { Text("„" + n + "“").font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }
                if now.decision != nil { decided }
                else if now.ask == nil, store.known { ways }
                else if !store.known { Text(T("Entscheiden geht, sobald der neue Stand auf dem Server ist. Anrufen und schreiben geht schon.")).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous)) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        } foot: {
            if now.ask != nil, now.decision == nil {
                PrimaryButton(title: T("Genehmigen"), isLoading: busy, solid: true) { answer(true) }
                QuietButton(title: T("Ablehnen")) { answer(false) }
            } else if way != nil {
                PrimaryButton(title: keyWord, isLoading: busy, isEnabled: ready, solid: true) { save() }
            }
        }
        .sheetGround()
        .presentationDetents([.height(min(760, height + (now.ask != nil ? 170 : way != nil ? 110 : 40)))])
        .animation(.schifta, value: way)
        .task {
            if let r: Card = try? await state.api.get("api/profile/card", query: ["email": item.email]), let p = r.card?.phone {
                phone = URL(string: "tel:" + p.filter { $0.isNumber || $0 == "+" })
            }
        }
        .sheet(item: $chat) { p in NavigationStack { ChatThreadView(person: p) }.environmentObject(state).schiftaSheet() }
    }

    /// Oben die Farbe: man sieht sofort, worum es geht.
    private var head: some View {
        let i = now, full = i.missing
        return TimelineView(.everyMinute) { c in
            HStack(alignment: .top, spacing: 14) {
                Avatar(name: i.name, size: 56, email: i.email, live: false)
                VStack(alignment: .leading, spacing: 6) {
                    StateTag(text: i.tag, tone: i.tone, onFull: full)
                    Text(i.name).font(.pt(22, .heavy)).tracking(-0.5).lineLimit(1).minimumScaleFactor(0.8)
                    Text(i.site + "\n" + [i.isToday ? T("Heute") : Fmt.date(fromDayKey: i.date).map { Fmt.dayShort($0) } ?? "", [i.startTime, i.endTime ?? ""].filter { !$0.isEmpty }.joined(separator: " – ")].filter { !$0.isEmpty }.joined(separator: ", "))
                        .font(.pt(15, .medium)).opacity(0.86).fixedSize(horizontal: false, vertical: true)
                    if full, i.isToday, i.decision == nil { Text(T("Seit %@ nicht da", ShiftCard.brief(i.late(c.date)))).font(.pt(17, .semibold)).monospacedDigit().padding(.top, 2) }
                    else if let d = ISODate.parse(i.saidAt) { Text(T("%@, gesagt %@", i.reason, (Calendar.current.isDateInToday(d) ? "" : Fmt.dayShort(d) + ", ") + Fmt.time(d))).font(.pt(15, .semibold)).padding(.top, 2).fixedSize(horizontal: false, vertical: true) }
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(full ? Color.white : Palette.ink)
            .padding(18).frame(maxWidth: .infinity, alignment: .leading)
            .background(i.tone.ground, in: RoundedRectangle(cornerRadius: 28, style: .continuous))
        }
    }

    private var reach: some View {
        HStack(spacing: 10) {
            if let phone { key("phone.fill", T("Anrufen")) { openURL(phone) } }
            key("bubble.left.fill", T("Schreiben")) { chat = ChatPerson(name: item.name, email: item.email, role: nil) }
        }
    }
    private func key(_ symbol: String, _ title: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 8) { Image(systemName: symbol).font(.mark(15, .semibold)); Text(title).font(.pt(17, .semibold)).lineLimit(1) }
                .foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    private var ways: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Was machst du?")).sectionHead()
            if item.isToday { pick(.ersatz, "person.2.fill", T("Ersatz finden"), T("Nello zeigt, wer jetzt frei ist.")) }
            if way == .ersatz { covers }
            if item.isToday { pick(.kommt, "clock.fill", T("Kommt später"), T("Bis dahin ist Ruhe.")) }
            if way == .kommt {
                HStack { Text(T("Ab wann?")).font(Typo.strong).foregroundStyle(Palette.ink); Spacer(); DatePicker("", selection: $comes, displayedComponents: .hourAndMinute).labelsHidden().tint(Palette.switchOn) }
                    .padding(.horizontal, 16).frame(minHeight: 54).background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).transition(.opacity)
            }
            pick(.entschuldigt, "checkmark", T("Entschuldigt"), T("Es gab einen Grund. Der Einsatz wird gelb."))
            pick(.unentschuldigt, "xmark", T("Unentschuldigt"), T("Bleibt rot und steht so im Protokoll."))
        }
    }

    private func pick(_ w: Way, _ symbol: String, _ title: String, _ sub: String) -> some View {
        let on = way == w
        return Button {
            Haptics.select()
            withAnimation(.schifta) { way = on ? nil : w }
            if w == .ersatz, cover == nil { Task { await loadCover() } }
            if w == .kommt { comes = Date().addingTimeInterval(1800) }
        } label: {
            HStack(spacing: 14) {
                Image(systemName: symbol).font(.mark(17, .semibold)).foregroundStyle(Palette.ink).frame(width: 26)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                    Text(sub).font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
                }
                .multilineTextAlignment(.leading)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
            .background(on ? Palette.picked : Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }

    @ViewBuilder private var covers: some View {
        if let cover {
            if cover.isEmpty { Text(T("Im Team ist gerade niemand frei.")).font(Typo.small).foregroundStyle(Palette.soft).padding(.horizontal, 6) }
            ForEach(cover) { p in
                let on = to == p.email
                Button { Haptics.select(); withAnimation(.schifta) { to = on ? nil : p.email } } label: {
                    HStack(spacing: 12) {
                        Avatar(name: p.name, size: 38, email: p.email, opens: false)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(Who.shown(p.name, p.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                            if let r = p.reasons?.prefix(2), !r.isEmpty { Text(r.joined(separator: ", ")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.9) }
                        }
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 12).padding(.vertical, 9).frame(maxWidth: .infinity, alignment: .leading)
                    .background(on ? Palette.picked : Color.clear, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).transition(.opacity)
            }
        } else { ProgressView().frame(maxWidth: .infinity, minHeight: 44) }
    }

    private var decided: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(now.byName.map { T("Entschieden von %@", $0) } ?? T("Entschieden")).font(Typo.small).foregroundStyle(Palette.soft)
            if store.known, now.decision != "ersatz" { QuietButton(title: T("Zurücknehmen"), isLoading: busy) { send(["decision": "offen"], close: false) } }
        }
    }

    private var keyWord: String {
        switch way {
        case .ersatz: return cover?.first { $0.email == to }.map { T("%@ einteilen", $0.name.components(separatedBy: " ").first ?? "") } ?? T("Ersatz einteilen")
        case .kommt: return T("Kommt um %@", Fmt.time(comes))
        case .entschuldigt: return T("Entschuldigen")
        default: return T("So festhalten")
        }
    }

    private func loadCover() async {
        let r: Covers? = try? await state.api.get("api/ausfall", query: ["ersatz": item.id, "email": item.email])
        withAnimation(.schifta) { cover = r?.people?.items ?? [] }
    }
    private func save() {
        guard let way else { return }
        var b: [String: Any] = ["decision": way.rawValue]
        if way == .ersatz { b["to"] = to ?? "" }
        if way == .kommt { b["comesAt"] = Fmt.time(comes) }
        send(b, close: true)
    }
    private func send(_ b: [String: Any], close: Bool) {
        guard !busy else { return }
        busy = true; error = nil
        Task {
            do { try await store.decide(item, b, state); Haptics.notify(.success); if close { dismiss() } }
            catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }
    private func answer(_ yes: Bool) {
        guard !busy else { return }
        busy = true; error = nil
        let i = now
        Task {
            do { try await store.answer(i, yes, state); Haptics.notify(.success); dismiss() }
            catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }
}

/// Alles der letzten Tage: erst was offen ist, dann was entschieden wurde.
struct AusfallList: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = AusfallStore.shared
    @State private var shown: AusfallItem?
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                Text(T("Nicht angetreten")).sheetTitle().padding(.bottom, 6)
                ForEach(store.items.filter { $0.state != "wartet" }) { i in
                    Button { Haptics.tap(); shown = i } label: {
                        HStack(spacing: 12) {
                            Avatar(name: i.name, size: 40, email: i.email, opens: false, live: false)
                            VStack(alignment: .leading, spacing: 4) {
                                Text(Who.shown(i.name, i.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                Text([i.site, Fmt.date(fromDayKey: i.date).map { Fmt.dayShort($0) } ?? "", i.startTime].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                                StateTag(text: i.tag, tone: i.tone)
                            }
                            Spacer(minLength: 0)
                        }
                        .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(i.tone.wash, in: RoundedRectangle(cornerRadius: 24, style: .continuous)).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 30)
        }
        .sheetGround()
        .sheet(item: $shown) { i in AusfallSheet(item: i).environmentObject(state).schiftaSheet() }
    }
}

/// Im Einsatz selbst: dieselbe Farbe oben, für die Leitung mit dem Weg zur Entscheidung.
struct AusfallBanner: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = AusfallStore.shared
    let entry: ScheduleEntry
    @State private var shown: AusfallItem?
    var body: some View {
        if let i = store.item(entry, nil) {
            let mine = i.email == (state.me?.email ?? "").lowercased(), can = state.lens == .admin && !mine
            Button { if can { Haptics.tap(); shown = i } } label: {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 5) {
                        StateTag(text: i.tag, tone: i.tone)
                        Text(i.missing ? (mine ? T("Du bist nicht angetreten.") : T("%@ ist nicht angetreten.", i.name.components(separatedBy: " ").first ?? i.name)) : i.reason).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                        if let n = i.note, !n.isEmpty { Text("„" + n + "“").font(.pt(15, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true) }
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    if can { Text(i.needsMe ? T("Entscheiden") : T("Ansehen")).font(.pt(15, .semibold)).foregroundStyle(i.tone.ink).padding(.horizontal, 14).frame(height: 38).background(i.tone.fill, in: Capsule()) }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(i.tone.wash, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).disabled(!can)
            .sheet(item: $shown) { AusfallSheet(item: $0).environmentObject(state).schiftaSheet() }
        }
    }
}

// MARK: - Die eigene Schicht

/// Unter der Start-Taste, wenn die eigene Schicht längst begonnen haben sollte: später kommen oder absagen, mit einem Tipp.
struct LateKeys: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var store = AusfallStore.shared
    @StateObject private var model = ShiftInfoModel()
    let entry: ScheduleEntry
    @State private var later = false
    @State private var cancel = false

    private var item: AusfallItem? { store.item(entry, nil) }

    var body: some View {
        if let i = item {
            VStack(alignment: .leading, spacing: 10) {
                if i.said {
                    HStack(spacing: 8) { StateTag(text: i.tag, tone: .yellow); Spacer(minLength: 0) }
                } else if i.missing, i.decision == nil {
                    HStack(spacing: 8) {
                        if store.known { key(T("Komme später")) { later = true } }
                        key(T("Kann nicht kommen")) { cancel = true }
                    }
                }
            }
            .padding(.top, 10).transition(.opacity)
            .sheet(isPresented: $later) { LaterSheet(item: i).environmentObject(state).schiftaSheet() }
            .sheet(isPresented: $cancel, onDismiss: { Task { await store.load(state) } }) {
                ShiftRequestForm(action: .absage, entry: entry, planned: true, model: model).environmentObject(state).fittedSheet().task { await model.load(entry) }
            }
        }
    }
    private func key(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(15, .semibold)).foregroundStyle(TagTone.red.ink).lineLimit(1).minimumScaleFactor(0.85)
                .frame(maxWidth: .infinity, minHeight: 44).background(TagTone.red.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }
}

/// „Komme später": eine Uhrzeit, mehr nicht. Die Leitung bekommt sofort Bescheid.
struct LaterSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let item: AusfallItem
    @State private var at = LaterSheet.round(Date().addingTimeInterval(1800))
    @State private var busy = false
    @State private var error: String?

    /// Auf fünf Minuten gerundet.
    static func round(_ d: Date) -> Date { Date(timeIntervalSince1970: (d.timeIntervalSince1970 / 300).rounded(.up) * 300) }

    var body: some View {
        FormSheet(title: T("Ab wann bist du da?"), button: T("Um %@ Bescheid geben", Fmt.time(at)), ready: true, busy: busy, error: error, go: send) {
            WrapRow(spacing: 8) {
                ForEach([15, 30, 60, 120], id: \.self) { m in
                    let d = Self.round(Date().addingTimeInterval(Double(m) * 60))
                    PickChip(T("in %@", ShiftCard.span(m)), on: Fmt.time(d) == Fmt.time(at)) { at = d }
                }
            }
            DatePicker(T("Uhrzeit"), selection: $at, displayedComponents: .hourAndMinute).font(Typo.strong).tint(Palette.switchOn)
                .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 58).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
        .environment(\.locale, Locale(identifier: L10n.shared.localeIdentifier))
        .presentationDetents([.height(400)])
    }
    private func send() {
        guard !busy else { return }
        busy = true; error = nil
        Task {
            do { try await AusfallStore.shared.decide(item, ["decision": "kommt", "comesAt": Fmt.time(at)], state); Haptics.notify(.success); state.notice = T("Deine Leitung weiß Bescheid."); dismiss() }
            catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }
}
