import SwiftUI

// Schicht im Detail, Server-Teil (Stefan, 15.12.2026): Arbeitgeber, Leute, Hinweise und die
// Aktionen Krank melden, Absagen, Verschieben, Nachfragen. Lesen: `GET api/schedule/detail`,
// handeln: `POST api/schedule/request`, entscheiden (Leitung): `PATCH`. Gleich wie im Web.

struct ShiftInfo: Decodable, Equatable {
    struct Person: Decodable, Equatable { var name: String; var email: String; var avatarUrl: String?; var me: Bool? }
    struct Employer: Decodable, Equatable { var id: String; var name: String; var logoUrl: String?; var own: Bool?; var contact: Person? }
    struct Crew: Decodable, Equatable, Identifiable { var name: String; var email: String; var avatarUrl: String?; var startTime: String?; var endTime: String?; var id: String { email } }
    struct Away: Decodable, Equatable { var kind: String; var status: String? }
    struct Worked: Decodable, Equatable { var status: String? }
    var entry: ScheduleEntry?
    var person: Person?
    var employer: Employer?
    var severalEmployers: Bool?
    var hints: [String: String?]?
    var crew: [Crew]?
    var shift: Worked?
    var absence: Away?
    var planned: Bool?
    var canDecide: Bool?
    /// Aufgaben, die der Server zu diesem Einsatz kennt: Rückfall, wenn die App sie selbst noch nicht geladen hat.
    struct Job: Decodable, Equatable, Identifiable { var id: String; var title: String? }
    var tasks: [Job]?
}

extension ScheduleEntry {
    /// Das Objekt des Einsatzes: das Feld `label`, bei alten Einträgen auch ein Titel, der genau ein Objekt ist. Leer = ohne Objekt.
    func place(_ sites: [JobSite]) -> String {
        let own = (label ?? "").trimmingCharacters(in: .whitespaces)
        if !own.isEmpty { return own }
        let t = (title ?? "").trimmingCharacters(in: .whitespaces).lowercased()
        return sites.first { $0.name.lowercased() == t }?.name ?? ""
    }
}

@MainActor
final class ShiftInfoModel: ObservableObject {
    @Published var info: ShiftInfo?
    @Published var busy = false
    @Published var error: String?
    @Published var done: String?
    @Published var gone = false
    /// Offenes Blatt einer Aktion: Löschen und Verschieben sitzen oben im Kopf, der Rest im Block darunter.
    @Published var form: ShiftAction?

    func actions(_ entry: ScheduleEntry, live: Bool) -> [ShiftAction] {
        guard info?.person?.me ?? true, (entry.date ?? "") >= Fmt.dayKey(Date()), info != nil, info?.absence == nil, !gone else { return [] }
        let hasBoss = info?.employer != nil && info?.employer?.own != true
        let request = info?.entry?.request ?? entry.request
        return ShiftAction.allCases.filter { a in
            switch a {
            case .krank: return hasBoss && info?.shift?.status != "done"
            case .frage: return hasBoss
            case .absage, .verschieben: return !live && info?.shift == nil && request?.status != "offen"
            }
        }
    }
    private let api = APIClient.shared

    private struct Reply: Decodable { var message: String?; var deleted: Bool? }

    /// Erst der gemerkte Stand, dann der frische: die Seite steht sofort da (Stefan, 26.12.2026, 10:58: „viel zu lange Ladezeit").
    func load(_ entry: ScheduleEntry) async {
        let q = Self.query(entry), key = Self.cacheKey(entry)
        error = nil
        if info == nil { info = api.cached(ShiftInfo.self, key: key) }
        // Frisch geplant und gleich angetippt: der Server kennt den Einsatz manchmal erst einen Moment später (Stefan, 30.12.2026, 05:02).
        // Darum zweimal still nachfragen, bevor ein Fehler dasteht.
        for attempt in 0..<3 {
            do {
                let fresh: ShiftInfo = try await api.get("api/schedule/detail", query: q, cacheKey: key)
                withAnimation(.schifta) { info = fresh; self.error = nil }
                return
            } catch {
                if attempt < 2 { try? await Task.sleep(nanoseconds: 1_200_000_000); continue }
                if info == nil { self.error = T("Die Einzelheiten laden gerade nicht.") }
            }
        }
    }

    private static func query(_ e: ScheduleEntry) -> [String: String] {
        var q = ["id": e.id]
        if let mail = e.userEmail { q["email"] = mail }
        return q
    }
    private static func cacheKey(_ e: ScheduleEntry) -> String { "einsatz-" + e.id }
    /// Was von diesem Einsatz schon auf dem Gerät liegt.
    static func known(_ e: ScheduleEntry) -> ShiftInfo? { APIClient.shared.cached(ShiftInfo.self, key: cacheKey(e)) }
    private static var warmed: Set<String> = []
    /// Lädt die nächsten Einsätze still vor, damit ein Tipp auf „Heute" sofort alles zeigt.
    static func warm(_ entries: [ScheduleEntry]) async {
        #if DEBUG
        if Szenen.aktiv != nil { return }
        #endif
        let api = APIClient.shared
        for e in entries.prefix(3) where !warmed.contains(e.id) {
            warmed.insert(e.id)
            let _: ShiftInfo? = try? await api.get("api/schedule/detail", query: query(e), cacheKey: cacheKey(e))
            let site = e.label ?? e.title ?? ""
            guard !site.isEmpty else { continue }
            let _: RoomSheetResponse? = try? await api.get("api/rooms", query: ["site": site], cacheKey: "raeume-" + site.lowercased())
            let _: OnSiteResponse? = try? await api.get("api/onsite", query: ["site": site], cacheKey: "vorort-" + site.lowercased())
        }
    }

    /// Aven hat mich als Ersatz eingeteilt, es passt aber nicht: der Nächste rückt nach.
    func cannot(_ pilot: ScheduleEntry.Autopilot, _ state: AppState) async {
        struct R: Decodable { var next: String? }
        guard !busy else { return }
        busy = true; error = nil
        defer { busy = false }
        do {
            let r: R = try await api.request("POST", "api/autopilot", body: ["action": "cannot", "event": pilot.event, "move": pilot.move])
            Haptics.notify(.success)
            withAnimation(.schifta) { done = r.next.map { T("Kein Problem. %@ übernimmt.", $0) } ?? T("Kein Problem, deine Leitung weiß Bescheid."); gone = true }
            await state.refreshSchedule()
        } catch { self.error = state.handle(error) }
    }

    @discardableResult
    func send(_ method: String, _ entry: ScheduleEntry, _ body: [String: Any], _ state: AppState) async -> Bool {
        guard !busy else { return false }
        busy = true; error = nil
        defer { busy = false }
        do {
            let r: Reply = try await api.request(method, "api/schedule/request", body: body.merging(["id": entry.id]) { a, _ in a })
            Haptics.notify(.success)
            withAnimation(.schifta) { done = r.message ?? T("Gespeichert."); gone = r.deleted ?? false }
            if !gone { await load(entry) }
            await state.refreshSchedule()
            return true
        } catch {
            Haptics.notify(.error)
            self.error = state.handle(error)
            return false
        }
    }
}

enum ShiftAction: String, Identifiable, CaseIterable {
    case krank, absage, verschieben, frage
    var id: String { rawValue }
    var image: String {
        switch self {
        case .krank: return "i3d-krank"
        case .absage: return "i3d-sanduhr"
        case .verschieben: return "i3d-kalender"
        case .frage: return "i3d-chat"
        }
    }
    func title(planned: Bool) -> String {
        switch self {
        case .krank: return T("Krank melden")
        case .absage: return planned ? T("Absagen") : T("Löschen")
        case .verschieben: return T("Verschieben")
        case .frage: return T("Nachfragen")
        }
    }
    func line(planned: Bool) -> String {
        switch self {
        case .krank: return T("Deine Leitung erfährt es sofort.")
        case .absage: return planned ? T("Deine Leitung entscheidet, bis dahin gilt die Schicht.") : T("Du hast sie selbst eingetragen, sie wird gelöscht.")
        case .verschieben: return planned ? T("Schlag eine neue Zeit vor, deine Leitung entscheidet.") : T("Gilt sofort.")
        case .frage: return T("Deine Frage landet im Chat bei der Leitung.")
        }
    }
}

/// Aktionen, offene Anfrage und Rückmeldung unter dem Kopf der Schicht.
struct ShiftActionsBlock: View {
    @EnvironmentObject private var state: AppState
    let entry: ScheduleEntry
    let live: Bool
    @ObservedObject var model: ShiftInfoModel
    /// Nur für die Leitung gesetzt: Objekt zuweisen oder ändern, Einsatz einer anderen Person löschen.
    var hasSite = true
    var assign: (() -> Void)? = nil
    var remove: (() -> Void)? = nil

    private var info: ShiftInfo? { model.info }
    private var mine: Bool { info?.person?.me ?? true }
    private var past: Bool { (entry.date ?? "") < Fmt.dayKey(Date()) }
    private var request: ShiftRequestInfo? { info?.entry?.request ?? entry.request }
    @State private var asking: ApproveAsk?

    /// Alle Aktionen als beschriftete Zeilen (Stefan, 30.12.2026, 05:02: nur Zeichen ohne Text versteht niemand).
    private var actions: [ShiftAction] { model.actions(entry, live: live) }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let d = model.done {
                Label(d, systemImage: "checkmark.circle.fill").font(Typo.strong).foregroundStyle(Palette.ink)
                    .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Color(hex: 0x1F7AF0).opacity(0.14), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let a = info?.absence {
                Label(AbsencesView.kindLabel(a.kind) + (a.status == "beantragt" ? ", " + T("wartet auf Freigabe") : ""), systemImage: "cross.case.fill")
                    .font(Typo.strong).foregroundStyle(Palette.live)
                    .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Palette.live.opacity(0.12), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            }
            if mine, !past, !model.gone, let pilot = entry.autopilot ?? info?.entry?.autopilot {
                VStack(alignment: .leading, spacing: 12) {
                    Text(T("Du springst für %@ ein.", (entry.coverFrom ?? info?.entry?.coverFrom ?? "").components(separatedBy: " ").first ?? "")).font(Typo.strong).foregroundStyle(Palette.ink)
                    pill(T("Geht bei mir nicht"), main: false) { Task { await model.cannot(pilot, state) } }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.live.opacity(0.12), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
            }
            if let r = request, !model.gone { requestCard(r) }
            if let e = model.error {
                VStack(alignment: .leading, spacing: 10) {
                    Text(e).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true)
                    if model.info == nil {
                        pill(T("Noch einmal"), main: false) { Task { await model.load(entry) } }
                    }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading)
                .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
            }
            if !actions.isEmpty || assign != nil || remove != nil {
                VStack(spacing: 0) {
                    if let assign { row(hasSite ? T("Objekt ändern") : T("Objekt zuweisen"), image: "i3d-objekte", run: assign) }
                    ForEach(actions) { a in
                        row(a.title(planned: info?.planned ?? true), image: a.image) { model.error = nil; model.form = a }
                    }
                    if let remove { row(T("Einsatz löschen"), image: nil, tone: Palette.danger, run: remove) }
                }
                .padding(.vertical, 6)
                .cardGround(22)
            }
        }
        .sheet(item: $model.form) { a in
            ShiftRequestForm(action: a, entry: entry, planned: info?.planned ?? true, model: model)
                .environmentObject(state)
                .presentationDetents([.medium, .large]).schiftaSheet()
        }
        .approveSheet($asking)
    }

    @ViewBuilder
    private func requestCard(_ r: ShiftRequestInfo) -> some View {
        if r.status == "offen" || (r.status == "abgelehnt" && mine) {
            VStack(alignment: .leading, spacing: 12) {
                Text(text(r)).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                if r.status == "offen" {
                    if info?.canDecide == true {
                        HStack(spacing: 10) {
                            pill(T("Zustimmen"), main: true) { asking = ask(r) }
                            pill(T("Ablehnen"), main: false) { decide("abgelehnt") }
                        }
                    } else if mine {
                        pill(T("Anfrage zurückziehen"), main: false) { Task { await model.send("POST", entry, ["kind": "zurueckziehen"], state) } }
                    }
                }
            }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.live.opacity(0.12), in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
    }

    private func text(_ r: ShiftRequestInfo) -> String {
        if r.status == "abgelehnt" { return [T("Deine Anfrage wurde abgelehnt."), r.answer].compactMap { $0 }.joined(separator: " ") }
        var out = r.kind == "absage" ? T("Absage angefragt.") : T("Neue Zeit angefragt:")
        if r.kind != "absage", let d = Fmt.date(fromDayKey: r.date) {
            out += " " + Fmt.dayLong(d) + ", " + [r.startTime, r.endTime].compactMap { $0 }.joined(separator: "–") + "."
        }
        if let n = r.note, !n.isEmpty { out += " „" + n + "“" }
        return out
    }

    /// Vor dem Zustimmen: was angefragt ist und was der Server danach tut (api/schedule/request).
    private func ask(_ r: ShiftRequestInfo) -> ApproveAsk {
        let cancel = r.kind == "absage", who = info?.person?.name
        var rows: [(String, String)] = [(T("Einsatz"), entry.label ?? entry.title ?? "")]
        if !cancel, let d = Fmt.date(fromDayKey: r.date) { rows.append((T("Neue Zeit"), Fmt.dayLong(d) + ", " + [r.startTime, r.endTime].compactMap { $0 }.joined(separator: "–"))) }
        if let n = r.note, !n.isEmpty { rows.append((T("Notiz"), n)) }
        let effects = [cancel ? T("Der Einsatz fällt aus dem Plan.") : T("Der Einsatz steht mit der neuen Zeit im Plan."),
                       T("%@ bekommt eine Nachricht.", (who ?? T("Die Person")).components(separatedBy: " ").first ?? "")]
        return ApproveAsk(title: cancel ? T("Absage bestätigen?") : T("Neue Zeit bestätigen?"), name: who, email: info?.person?.email ?? entry.userEmail, line: nil, rows: rows, effects: effects) { decide("genehmigt") }
    }

    private func row(_ title: String, image: String?, tone: Color = Palette.ink, run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            HStack(spacing: 10) {
                Group {
                    if let image { Image(image).resizable().scaledToFit() }
                    else { Image(systemName: "trash").font(.mark(17, .semibold)) }
                }
                .frame(width: 27, height: 27)
                Text(title).font(Typo.row).lineLimit(1)
                Spacer(minLength: 0)
            }
            .foregroundStyle(tone)
            .padding(.horizontal, 20).frame(minHeight: 52).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).disabled(model.busy)
    }

    private func decide(_ d: String) {
        Task { await model.send("PATCH", entry, ["email": info?.person?.email ?? entry.userEmail ?? "", "decision": d], state) }
    }

    private func pill(_ t: String, main: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(Typo.strong).foregroundStyle(main ? Palette.startGlyph : Palette.ink)
                .frame(maxWidth: .infinity, minHeight: 48).background(main ? Palette.action : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle()).disabled(model.busy)
    }
}

/// „Schicht beenden" im Aufbau der neuen Blätter (M36): Griff, Objekt, Zeit, eine blaue Haupttaste. Endet die Schicht viel früher als
/// geplant (weniger als die Hälfte), fragt es kurz nach dem Grund; er geht als `earlyReason` mit (K6).
struct EndShiftSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let shift: Shift
    /// Liegt das Blatt über einem anderen, führt ein Pfeil eine Ebene zurück.
    var back = false
    let end: (String?) -> Void

    @State private var reason = ""
    @State private var missing = false
    @State private var height: CGFloat = 340
    /// Beim Öffnen festgehalten, damit die Frage nicht mitten im Lesen verschwindet.
    @State private var opened = Date()

    private var reasons: [(String, String)] { [("fertig", T("Fertig")), ("abgebrochen", T("Abgebrochen")), ("abgeloest", T("Wurde abgelöst")), ("anderes", T("Anderes"))] }
    private var place: String { (shift.label ?? "").trimmingCharacters(in: .whitespaces) }

    /// Geplante Minuten des Einsatzes, zu dem diese Schicht gehört: gleicher Tag, gleiches Objekt, die nächstliegende Anfangszeit.
    private var planned: Int? {
        let start = shift.startDate ?? opened
        let day = Fmt.dayKey(start)
        let today = state.schedule.filter { $0.date == day }
        let same = place.isEmpty ? (today.count == 1 ? today : []) : today.filter { $0.place(state.sites).lowercased() == place.lowercased() }
        let c = Calendar.current.dateComponents([.hour, .minute], from: start)
        let at = (c.hour ?? 0) * 60 + (c.minute ?? 0)
        guard let e = same.min(by: { abs((ShiftCard.minutes($0.startTime) ?? 0) - at) < abs((ShiftCard.minutes($1.startTime) ?? 0) - at) }),
              let a = ShiftCard.minutes(e.startTime), let b = ShiftCard.minutes(e.endTime), a != b else { return nil }
        return b > a ? b - a : b - a + 1440
    }
    private var early: Bool {
        guard let p = planned else { return false }
        return shift.netMs(now: opened) / 60_000 < Double(p) / 2
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                if back {
                    Button { Haptics.tap(); dismiss() } label: { HeadDisc("chevron.left") }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Zurück"))
                }
                Text(early ? T("Schon fertig?") : T("Schicht beenden?")).sheetTitle()
                HStack(spacing: 14) {
                    if !place.isEmpty { SitePhotoBadge(name: place, size: 52) }
                    VStack(alignment: .leading, spacing: 1) {
                        Text(place.isEmpty ? T("Ohne Objekt") : place).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                        Text(Fmt.duration(ms: shift.netMs(now: opened))).font(.pt(28, .heavy)).tracking(-0.6).foregroundStyle(Palette.ink).monospacedDigit().lineLimit(1)
                    }
                    Spacer(minLength: 0)
                }
                if early, let p = planned {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(T("Geplant waren %@.", String(ShiftCard.brief(p).reversed().drop(while: { $0 == "." }).reversed()))).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                        WrapRow(spacing: 8) {
                            ForEach(reasons, id: \.0) { r in PickChip(r.1, on: reason == r.0) { reason = r.0; missing = false } }
                        }
                        if missing {
                            Text(T("Wähle kurz den Grund.")).font(.pt(15, .semibold)).foregroundStyle(Palette.danger)
                                .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                                .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        }
                    }
                }
                VStack(spacing: 10) {
                    BigButton(title: T("Beenden"), busy: state.busyShift, stops: true) {
                        if early && reason.isEmpty { Haptics.notify(.warning); withAnimation(.schifta) { missing = true }; return }
                        end(early ? reason : nil)
                        dismiss()
                    }
                    Button { Haptics.tap(); dismiss() } label: {
                        Text(T("Abbrechen")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(height + Metrics.gripSpace)]).schiftaSheet()
    }
}

/// Die Leitung gibt einem Einsatz sein Objekt (M32). Ein Tipp auf ein Objekt speichert. Server: `POST api/admin/assign`.
struct AssignSiteSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let entry: ScheduleEntry
    var back = false
    var done: (String) -> Void = { _ in }

    @State private var busy = ""
    @State private var error: String?
    @State private var height: CGFloat = 340

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if back {
                    Button { Haptics.tap(); dismiss() } label: { HeadDisc("chevron.left") }
                        .buttonStyle(PressStyle()).accessibilityLabel(T("Zurück"))
                }
                Text(T("Objekt zuweisen")).sheetTitle()
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(16)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
                VStack(spacing: 2) {
                    ForEach(state.sites) { s in
                        Button { save(s.name) } label: {
                            HStack(spacing: 14) {
                                SitePhotoBadge(name: s.name, size: 48)
                                Text(s.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                                Spacer(minLength: 8)
                                if busy == s.name { ProgressView() }
                            }
                            .padding(.vertical, 8).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle()).disabled(!busy.isEmpty)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 8).padding(.bottom, 16)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        }
        .scrollBounceBehavior(.basedOnSize)
        .sheetGround().presentationDetents([.height(height + Metrics.gripSpace), .large]).schiftaSheet()
    }

    private func save(_ name: String) {
        Haptics.tap()
        busy = name; error = nil
        Task {
            do {
                let title = (entry.title ?? "").isEmpty ? name : (entry.title ?? name)
                var body: [String: Any] = ["kind": "schedule.update", "forEmail": entry.userEmail ?? state.me?.email ?? "", "entryId": entry.id,
                                           "startTime": entry.startTime ?? "", "title": title, "label": name]
                if let end = entry.endTime, !end.isEmpty { body["endTime"] = end }
                _ = try await state.api.raw("POST", "api/admin/assign", body: body)
                Haptics.notify(.success)
                await state.refreshSchedule()
                state.planTick += 1
                done(name)
                dismiss()
            } catch { self.error = state.handle(error); busy = "" }
        }
    }
}

/// Krank melden, absagen, verschieben oder nachfragen: ein Blatt, gleich aufgebaut (Stefan, 26.12.2026, 10:18: „das besser
/// machen, hier ausarbeiten"). Oben steht, an wen es geht und um welche Schicht, dann nur, was gebraucht wird.
struct ShiftRequestForm: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let action: ShiftAction
    let entry: ScheduleEntry
    let planned: Bool
    @ObservedObject var model: ShiftInfoModel
    @StateObject private var talk = AvenDictation()
    @FocusState private var typing: Bool
    @State private var note = ""
    @State private var until = Date()
    @State private var day = Date()
    @State private var from = Date()
    @State private var to = Date()

    private var first: Date { Fmt.date(fromDayKey: entry.date) ?? Date() }
    private var empty: Bool { note.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
    private var ready: Bool { action != .frage || !empty }
    /// Was meistens gefragt wird: ein Tipp füllt das Feld, ändern geht immer.
    private var questions: [String] { [T("Wo ist der Schlüssel?"), T("Was ist zuerst dran?"), T("Wer ist mit dabei?"), T("Kann ich früher anfangen?")] }

    var body: some View {
        FormSheet(title: action.title(planned: planned), button: button, ready: ready, busy: model.busy, error: model.error, go: submit) {
            head
            if action == .frage {
                WrapRow(spacing: 8) { ForEach(questions, id: \.self) { q in PickChip(q, on: note == q) { note = note == q ? "" : q } } }
            }
            if action == .krank {
                field { DatePicker(T("Krank bis einschließlich"), selection: $until, in: first..., displayedComponents: .date) }
            }
            if action == .verschieben {
                VStack(spacing: 10) {
                    field { DatePicker(T("Neuer Tag"), selection: $day, in: Calendar.current.startOfDay(for: Date())..., displayedComponents: .date) }
                    HStack(spacing: 10) {
                        field { DatePicker(T("Von"), selection: $from, displayedComponents: .hourAndMinute) }
                        field { DatePicker(T("Bis"), selection: $to, displayedComponents: .hourAndMinute) }
                    }
                }
            }
            if action != .absage || planned { box }
        }
        .environment(\.locale, Locale(identifier: L10n.shared.localeIdentifier))
        .onDisappear { talk.stop() }
        .onAppear {
            until = first
            day = max(first, Calendar.current.startOfDay(for: Date()))
            from = clock(entry.startTime) ?? from
            to = clock(entry.endTime) ?? from.addingTimeInterval(7200)
        }
    }

    /// An wen es geht, mit Gesicht und Namen. Ohne Ansprechperson steht das Zeichen der Aktion da.
    private var head: some View {
        HStack(spacing: 14) {
            if let c = model.info?.employer?.contact, planned {
                Avatar(name: c.name, size: 46, email: c.email, url: c.avatarUrl)
            } else {
                Image(action.image).resizable().scaledToFit().frame(width: 34, height: 34).frame(width: 46, height: 46)
            }
            VStack(alignment: .leading, spacing: 2) {
                if let c = model.info?.employer?.contact, planned {
                    Text(T("An %@", c.name)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                }
                Text([entry.label ?? entry.title ?? "", Fmt.dayShort(first), entry.startTime ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))
                    .font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                Text(action.line(planned: planned)).font(Typo.small).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
    }

    /// Schreiben oder sprechen: das Mikrofon sitzt im Feld, unten rechts.
    private var box: some View {
        VStack(alignment: .leading, spacing: 8) {
            TextField(action == .frage ? T("Was möchtest du wissen?") : T("Kurzer Grund (wenn du magst)"), text: $note, axis: .vertical)
                .lineLimit(2...8).focused($typing)
                .font(.pt(17, .medium)).foregroundStyle(Palette.ink)
            HStack {
                if talk.on { Text(T("Ich höre zu …")).font(.pt(14, .semibold)).foregroundStyle(Palette.link).transition(.opacity) }
                Spacer(minLength: 0)
                Button { Haptics.tap(); speak() } label: {
                    Image(systemName: talk.on ? "stop.fill" : "mic.fill").font(.mark(15, .bold))
                        .foregroundStyle(talk.on ? Palette.startGlyph : Palette.smallKeyGlyph)
                        .frame(width: 38, height: 38)
                        .background(talk.on ? AnyShapeStyle(Palette.calm) : Palette.smallKey, in: Circle())
                        .scaleEffect(talk.on ? 1 + min(0.14, talk.level * 0.2) : 1)
                        .animation(.easeOut(duration: 0.15), value: talk.level)
                }
                .buttonStyle(PressStyle()).accessibilityLabel(talk.on ? T("Lieber tippen") : T("Sprechen"))
            }
            if let p = talk.problem { Text(p).font(.pt(14, .semibold)).foregroundStyle(Palette.danger).fixedSize(horizontal: false, vertical: true) }
        }
        .padding(.leading, 18).padding(.trailing, 10).padding(.top, 16).padding(.bottom, 10)
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        .contentShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .onTapGesture { typing = true }
        .animation(.schifta, value: talk.on)
    }

    private func speak() {
        if talk.on { talk.stop(); return }
        typing = false
        talk.start(from: note, hints: state.sites.map(\.name), text: { note = $0 }, send: { talk.stop(); submit() })
    }

    private var button: String {
        switch action {
        case .krank: return T("Krank melden")
        case .frage: return T("Senden")
        case .absage: return planned ? T("Anfragen") : T("Löschen")
        case .verschieben: return planned ? T("Anfragen") : T("Verschieben")
        }
    }

    private func field<C: View>(@ViewBuilder _ content: () -> C) -> some View {
        content().font(Typo.strong).tint(Palette.switchOn)
            .padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 58)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    private func clock(_ s: String?) -> Date? {
        let p = (s ?? "").split(separator: ":").compactMap { Int($0) }
        guard p.count == 2 else { return nil }
        return Calendar.current.date(bySettingHour: p[0], minute: p[1], second: 0, of: Date())
    }

    private func submit() {
        guard ready, !model.busy else { return }
        talk.stop()
        var body: [String: Any] = ["kind": action.rawValue, "note": note]
        if action == .krank { body["to"] = Fmt.dayKey(until) }
        if action == .verschieben { body["date"] = Fmt.dayKey(day); body["startTime"] = Fmt.time(from); body["endTime"] = Fmt.time(to) }
        Task { if await model.send("POST", entry, body, state) { dismiss() } }
    }
}

/// „Gut zu wissen": der eine farbige Kasten auf der Seite (Stefan, 26.12.2026, 20:35: „Hinweis mehr einfärben, hervorstechen").
/// Himmel und ein Hauch Sand wie die Profilkarte (27.12.2026, ein Theme überall), je Hinweis ein eigenes Zeichen. „Wichtig" steht immer zuerst.
struct HintCard: View {
    let rows: [(String, String)]
    static let tone = Color(light: 0x2F83DA, dark: 0x7DB9F7)
    private static let deep = Color(light: 0x2F83DA, dark: 0x7DB9F7)

    private func symbol(_ t: String) -> String {
        switch t {
        case T("Zugang"): return "key.fill"
        case T("Material"): return "shippingbox.fill"
        case T("Alarm"): return "bell.fill"
        case T("Parken"): return "car.fill"
        case T("Wichtig"): return "exclamationmark"
        default: return "mappin"
        }
    }

    var body: some View {
        let list = rows.filter { $0.0 == T("Wichtig") } + rows.filter { $0.0 != T("Wichtig") }
        VStack(alignment: .leading, spacing: 15) {
            Text(T("Gut zu wissen")).font(.pt(17, .semibold)).tracking(-0.3).foregroundStyle(Self.deep).accessibilityAddTraits(.isHeader)
            ForEach(list, id: \.0) { r in
                HStack(alignment: .top, spacing: 12) {
                    // Nur das Zeichen in der Farbe, keine farbige Kachel dahinter (Stefan, 26.12.2026, 22:16).
                    Image(systemName: symbol(r.0)).font(.mark(18, .semibold)).foregroundStyle(Self.tone).frame(width: 26, height: 38).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(r.0).font(.pt(14, .medium)).foregroundStyle(Self.deep)
                        Text(r.1).font(.pt(17, .semibold)).tracking(-0.2).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                    }
                    Spacer(minLength: 0)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: Metrics.cardRadius, style: .continuous)
                .fill(LinearGradient(colors: [Color(light: 0xD3E8FD, dark: 0x1B2A3B), Color(light: 0xEAF4FE, dark: 0x161D26), Color(light: 0xF7F0E2, dark: 0x201D18)], startPoint: .topLeading, endPoint: .bottomTrailing))
        }
    }
}

/// Arbeitgeber, Kolleginnen und Kollegen, Hinweise vor Ort.
struct ShiftPeopleBlock: View {
    let info: ShiftInfo

    private static let labels: [(String, String)] = [("access", "Zugang"), ("alarmHint", "Alarm"), ("materials", "Material"), ("todo", "Wichtig"), ("parking", "Parken"), ("onSite", "Vor Ort")]

    private var hints: [(String, String)] {
        Self.labels.compactMap { k, l in
            guard let v = info.hints?[k] ?? nil, !v.isEmpty else { return nil }
            return (T(l), v)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            // Der eigene Betrieb braucht hier keine Karte; ein anderer Arbeitgeber schon.
            if let e = info.employer, e.own != true {
                block(T("Arbeitgeber")) {
                    HStack(spacing: 13) {
                        Text(String(e.name.prefix(1)).uppercased()).font(.pt(20, .heavy)).foregroundStyle(Palette.startGlyph)
                            .frame(width: 46, height: 46).background(Palette.calm, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.name).font(Typo.strong).foregroundStyle(Palette.ink)
                            if e.own != true, let c = e.contact { Text(T("Ansprechperson %@", c.name)).font(Typo.small).foregroundStyle(Palette.soft) }
                        }
                        Spacer(minLength: 0)
                    }
                }
            }
            if let crew = info.crew, !crew.isEmpty {
                block(T("Mit dabei")) {
                    ForEach(crew) { p in
                        HStack(spacing: 12) {
                            Avatar(name: p.name, size: 42, email: p.email, url: p.avatarUrl)
                            VStack(alignment: .leading, spacing: 1) {
                                Text(p.name).font(Typo.strong).foregroundStyle(Palette.ink)
                                Text(T("%@ Uhr", [p.startTime, p.endTime].compactMap { $0 }.joined(separator: "–"))).font(Typo.small).foregroundStyle(Palette.soft)
                            }
                            Spacer(minLength: 0)
                        }
                    }
                }
            }
            if !hints.isEmpty {
                HintCard(rows: hints)
            }
        }
    }

    private func block<C: View>(_ title: String, @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 13) {
            Text(title).sectionHead()
            content()
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround().environment(\.onCard, true)
    }
}

// MARK: - Mehrere Arbeitgeber

struct EmployerOption: Decodable, Identifiable, Equatable { var id: String; var name: String; var role: String?; var active: Bool?; var contactName: String? }

/// Alle Firmen, bei denen ich arbeite: wechseln oder mit Code beitreten.
/// `GET/POST api/employers`, Beitritt über `POST api/company`.
struct EmployersSection: View {
    @EnvironmentObject private var state: AppState
    @State private var list: [EmployerOption] = []
    @State private var busy: String?
    @State private var joining = false
    @State private var founding = false
    @State private var code = ""
    @State private var error: String?

    private struct Reply: Decodable { var employers: [EmployerOption]? }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(T("Arbeitgeber")).sectionHead()
            ForEach(list) { e in
                Button { choose(e) } label: {
                    HStack(spacing: 13) {
                        ToneTile(size: 44, ground: Palette.surface) { Text(String(e.name.prefix(1)).uppercased()).font(.fixed(20, .heavy)) }
                        VStack(alignment: .leading, spacing: 2) {
                            Text(e.name).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1)
                            Text(role(e)).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 0)
                        if busy == e.id { ProgressView() }
                        else if list.count > 1 {
                            Text(e.active == true ? T("Gewählt") : T("Wechseln")).font(.pt(15, .bold))
                                // Grau: bei drei Firmen standen sonst zwei blaue Tasten untereinander.
                                .foregroundStyle(e.active == true ? Palette.live : Palette.ink)
                                .padding(.horizontal, e.active == true ? 4 : 14).padding(.vertical, 8)
                                .background(e.active == true ? AnyShapeStyle(Color.clear) : Palette.smallKey, in: Capsule())
                        }
                    }
                    .padding(12)
                    .background(e.active == true ? Palette.live.opacity(0.11) : Palette.fill, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
                }
                .buttonStyle(PressStyle()).disabled(e.active == true || busy != nil)
            }
            if joining {
                HStack(spacing: 10) {
                    TextField(T("Einladungs-Code"), text: $code).textInputAutocapitalization(.characters).autocorrectionDisabled()
                        .font(.pt(17, .semibold)).submitLabel(.join).onSubmit(join)
                        .padding(.horizontal, 16).frame(minHeight: 48).background(Palette.fill, in: Capsule())
                    Button(action: join) {
                        Group { if busy == "join" { ProgressView().tint(Palette.smallKeyGlyph) } else { Text(T("Beitreten")) } }
                            .font(Typo.strong).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 18).frame(minHeight: 48).background(Palette.smallKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(code.trimmingCharacters(in: .whitespaces).isEmpty || busy != nil)
                }
                Button { Haptics.tap(); withAnimation(.schifta) { joining = false; code = ""; error = nil } } label: {
                    Text(T("Abbrechen")).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).disabled(busy != nil)
            } else {
                Button { withAnimation(.schifta) { joining = true } } label: {
                    Text(list.isEmpty ? T("Firma beitreten") : T("Arbeitgeber hinzufügen")).font(Typo.strong).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
                // Aus Versehen als Mitarbeiter da, oder jetzt selbst Chef.
                if !list.contains(where: { $0.role == "owner" }), !state.isDemo {
                    Button { Haptics.tap(); founding = true } label: {
                        Text(T("Eigene Firma gründen")).font(Typo.strong).foregroundStyle(Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger) }
            Text(T("Du kannst bei mehreren Firmen arbeiten. Jede sieht nur ihre eigenen Schichten.")).font(Typo.small).foregroundStyle(Palette.soft)
                .fixedSize(horizontal: false, vertical: true)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .cardGround().environment(\.onCard, true)
        .sheet(isPresented: $founding) { OwnCompanySheet().environmentObject(state).presentationDetents(Metrics.tall).schiftaSheet() }
        .task { await load() }
    }

    private func role(_ e: EmployerOption) -> String {
        // Dieselben Wörter wie überall (M22): Inhaber, Leitung, Auftraggeber, Reinigungskraft.
        let word = roleWord(owner: e.role == "owner", memberRole: e.role)
        return e.role == "worker" ? [word, e.contactName].compactMap { $0 }.joined(separator: ", ") : word
    }

    private func load() async {
        // Erst der letzte Stand: ohne Netz stand hier „Firma beitreten", als gäbe es keine.
        if list.isEmpty, let c = state.api.cached(Reply.self, key: "employers") { list = c.employers ?? [] }
        if let r: Reply = try? await state.api.get("api/employers", cacheKey: "employers") { withAnimation(.schifta) { list = r.employers ?? [] } }
    }

    private func choose(_ e: EmployerOption) {
        busy = e.id; error = nil
        Task {
            do {
                let r: Reply = try await state.api.request("POST", "api/employers", body: ["id": e.id])
                Haptics.notify(.success)
                withAnimation(.schifta) { list = r.employers ?? list }
                await state.reloadAccount()
            } catch { self.error = state.handle(error) }
            busy = nil
        }
    }

    private func join() {
        let c = code.trimmingCharacters(in: .whitespaces)
        guard !c.isEmpty, busy == nil else { return }
        busy = "join"; error = nil
        Task {
            do {
                _ = try await state.api.raw("POST", "api/company", body: ["action": "join", "code": c])
                Haptics.notify(.success)
                joining = false; code = ""
                await state.reloadAccount()
                await load()
            } catch { self.error = state.handle(error); Haptics.notify(.error) }
            busy = nil
        }
    }
}
