import SwiftUI

// Nachrichten in vier Farben und der Weg von der Nachricht zur Schicht (Stefan, 31.12.2026, 11:20):
// Rot = Risiko, Gelb = dringend, Grün = erledigt, Blau = freigegeben. Ein Tipp öffnet die Schicht mit Zeiten, Prüfung und Protokoll.

struct NoteMark: Equatable {
    let text: String
    let tone: TagTone

    /// „… hat noch nicht begonnen": steht auf Heute schon als rote Karte.
    static func isMissing(_ n: AppNotification) -> Bool { n.kind == "shift.start" && (n.title ?? "").lowercased().contains("noch nicht begonnen") }

    /// Die Texte kommen deutsch vom Server; gelesen wird Art und Titel, damit es auch mit dem jetzigen Server-Stand stimmt.
    @MainActor static func of(_ n: AppNotification) -> NoteMark? {
        let k = n.kind ?? "", t = ((n.title ?? "") + " " + (n.body ?? "")).lowercased(), head = (n.title ?? "").lowercased()
        // Was fertig ist, behält seine Farbe auch gelesen.
        if k == "time.decision" {
            if head.contains("freigegeben") { return NoteMark(text: T("Freigegeben"), tone: .blue) }
            if head.contains("zurück") { return NoteMark(text: T("Zurückgegeben"), tone: .yellow) }
            if head.contains("korrigiert") { return NoteMark(text: T("Korrigiert"), tone: .yellow) }
        }
        if k == "shift.done" || k == "task.done" || k == "room.done" { return NoteMark(text: T("Erledigt"), tone: .green) }
        if k == "shift.decision", head.contains("nicht angetreten") { return NoteMark(text: T("Nicht angetreten"), tone: .red) }
        if k.hasSuffix(".decision") {
            if head.contains("abgelehnt") { return NoteMark(text: T("Abgelehnt"), tone: .red) }
            if ["genehmigt", "bestätigt", "verschoben", "freigegeben", "entschuldigt", "eingetragen", "angenommen"].contains(where: { head.contains($0) }) { return NoteMark(text: T("Genehmigt"), tone: .blue) }
        }
        guard n.isUnread || n.level != nil else { return nil }
        if isMissing(n) { return NoteMark(text: T("Fehlt"), tone: .red) }
        if k == "incident.new" || k == "note.damage" || t.contains("zahlung hat nicht geklappt") { return NoteMark(text: T("Risiko"), tone: .red) }
        if n.level == "dringend" { return NoteMark(text: T("Dringend"), tone: .yellow) }
        if n.level == "wichtig" { return NoteMark(text: T("Wichtig"), tone: .yellow) }
        return nil
    }
}

/// Eine beendete Schicht: wer, wo, wie lange, was die Prüfung sagt, das Protokoll. Die Leitung gibt sie von hier frei, schickt sie zurück
/// oder fragt nach (Stefan, 30.12.2026, 03:29); die Person selbst korrigiert eine zurückgeschickte Zeit (`TimeFixSheet`).
struct ShiftProofSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let id: String
    let email: String?

    struct Row: Decodable, Equatable {
        struct Approval: Decodable, Equatable { var status: String?; var byName: String?; var at: String?; var comment: String? }
        struct Pause: Decodable, Equatable { var startAt: String?; var endAt: String? }
        var id: String; var userEmail: String?; var userName: String?
        var startAt: String; var endAt: String?; var label: String?
        var netMinutes: Int?; var breakMinutes: Int?
        var breaks: LossyList<Pause>?
        var approval: Approval?; var check: ProtectionData.Check?; var note: String?; var own: Bool?
        var lines: [String: [Line]]? = nil
        static func == (a: Row, b: Row) -> Bool { a.id == b.id && a.approval == b.approval && a.startAt == b.startAt && a.endAt == b.endAt && a.netMinutes == b.netMinutes && a.check == b.check }
    }
    /// Eine geprüfte Einzelheit: Ort, Zeit, Pause, Aufgaben oder Meldung.
    struct Line: Decodable, Hashable { var area: String?; var level: String?; var text: String }
    private struct Listing: Decodable { var times: LossyList<Row>? }
    private struct Checked: Decodable { var check: ProtectionData.Check?; var lines: [String: [Line]]? }
    private enum Mode { case rest, back, ask }
    private struct Ok: Decodable {}

    @State private var row: Row?
    @State private var loaded = false
    @State private var offline = false
    @State private var busy = false
    @State private var error: String?
    @State private var mode: Mode = .rest
    @State private var why = ""
    @State private var question = ""
    @State private var fixing: Shift?
    @State private var height: CGFloat = 460

    private var released: Bool { row?.approval?.status == "freigegeben" }
    private var returned: Bool { row?.approval?.status == "zurueck" }
    private var findings: [String] {
        guard let c = row?.check else { return [] }
        let list = c.findings
        return list.isEmpty ? c.points.filter { $0.level == "hinweis" }.map { Say.point($0) } : list
    }
    private var tone: TagTone { released ? .blue : returned || !findings.isEmpty ? .yellow : .green }
    private var word: String { released ? T("Freigegeben") : returned ? T("Zurückgegeben") : findings.isEmpty ? T("Erledigt") : T("Bitte ansehen") }
    private var canDecide: Bool { state.lens == .admin && row != nil && row?.approval == nil && row?.own != true && row?.endAt != nil }
    private var mine: Bool { row?.userEmail.map { $0.lowercased() == (state.me?.email ?? "").lowercased() } ?? true }
    private var canAsk: Bool { state.lens == .admin && row != nil && !mine }
    /// Die eigene, zurückgeschickte Zeit: hier lässt sie sich ändern.
    private var fixable: Shift? {
        guard returned, mine, let r = row else { return nil }
        return state.shifts.first { $0.id == r.id }
    }
    private func filled(_ t: String) -> Bool { t.trimmingCharacters(in: .whitespaces).count >= 3 }
    private var footHeight: CGFloat { mode != .rest ? 110 : canDecide ? 170 : canAsk || fixable != nil ? 110 : 40 }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 16) {
                if let r = row { content(r) }
                else if loaded, offline { EmptyState(symbol: "wifi.slash", title: T("Gerade nicht erreichbar"), text: T("Schließ das Blatt und versuch es gleich noch einmal.")) }
                else if loaded { EmptyState(symbol: "clock", title: T("Schicht nicht gefunden"), text: T("Sie wurde vielleicht gelöscht oder korrigiert.")) }
                else { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                if let error { Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(14).frame(maxWidth: .infinity, alignment: .leading).background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous)) }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
        } foot: {
            switch mode {
            case .back:
                HStack(spacing: 10) {
                    QuietButton(title: T("Abbrechen")) { turn(.rest) }
                    PrimaryButton(title: T("Senden"), isLoading: busy, isEnabled: filled(why), solid: true) { decide("zurueck") }
                }
            case .ask:
                HStack(spacing: 10) {
                    QuietButton(title: T("Abbrechen")) { turn(.rest) }
                    PrimaryButton(title: T("Senden"), isLoading: busy, isEnabled: filled(question), solid: true) { ask() }
                }
            case .rest:
                if canDecide {
                    PrimaryButton(title: findings.isEmpty ? T("Zeit freigeben") : T("Trotzdem freigeben"), isLoading: busy, solid: true) { decide("freigegeben") }
                    HStack(spacing: 10) {
                        if canAsk { QuietButton(title: T("Nachfragen")) { turn(.ask) } }
                        QuietButton(title: T("Zurückschicken")) { turn(.back) }
                    }
                } else if let s = fixable {
                    PrimaryButton(title: T("Zeit korrigieren"), solid: true) { fixing = s }
                } else if canAsk {
                    QuietButton(title: T("Nachfragen")) { turn(.ask) }
                }
            }
        }
        .sheetGround()
        .presentationDetents([.height(min(780, height + footHeight))])
        .task { await load() }
        .sheet(item: $fixing, onDismiss: { Task { await load() } }) { s in TimeFixSheet(shift: s).presentationDetents([.fraction(0.76), .large]).schiftaSheet() }
    }

    @ViewBuilder private func content(_ r: Row) -> some View {
        let full = tone == .blue, site = (r.label ?? "").trimmingCharacters(in: .whitespaces)
        let who = r.userName.map { Who.shown($0, r.userEmail) } ?? T("Ich")
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 14) {
                Avatar(name: r.userName ?? state.me?.name ?? "", size: 52, email: r.userEmail ?? state.me?.email, live: false)
                VStack(alignment: .leading, spacing: 5) {
                    StateTag(text: word, tone: tone, onFull: full)
                    Text(who).font(.pt(20, .bold)).tracking(-0.4).lineLimit(1)
                    Text([site.isEmpty ? T("Ohne Objekt") : site, ISODate.parse(r.startAt).map { Fmt.dayShort($0) } ?? ""].filter { !$0.isEmpty }.joined(separator: ", ")).font(.pt(15, .medium)).opacity(0.86).lineLimit(1).minimumScaleFactor(0.85)
                }
                Spacer(minLength: 0)
            }
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(ShiftCard.brief(r.netMinutes ?? 0)).font(.fixed(34, .heavy)).tracking(-1).monospacedDigit()
                Spacer(minLength: 0)
                Text(Fmt.time(iso: r.startAt) + " – " + Fmt.time(iso: r.endAt)).font(.pt(17, .semibold)).monospacedDigit().opacity(0.9)
            }
            .lineLimit(1).minimumScaleFactor(0.8)
        }
        .foregroundStyle(full ? Color.white : Palette.ink)
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background(tone.ground, in: RoundedRectangle(cornerRadius: 28, style: .continuous))

        // Das Feld steht gleich unter der Karte: so sieht man es auch, wenn darunter viel geprüft wurde.
        if mode == .back {
            TextField(T("Was soll geändert werden?"), text: $why, axis: .vertical).lineLimit(2...8).fieldStyle().transition(.opacity)
        }
        if mode == .ask {
            TextField(T("Frage an %@", (r.userName ?? "").components(separatedBy: " ").first ?? ""), text: $question, axis: .vertical).lineLimit(2...8).fieldStyle().transition(.opacity)
        }
        // Steht die Pause schon bei den geprüften Zeilen, hier nicht noch einmal.
        if r.lines == nil, let b = r.breakMinutes, b > 0 { line("cup.and.saucer.fill", T("Pause"), ShiftCard.brief(b)) }
        if released, let by = r.approval?.byName { line("checkmark", T("Freigegeben von"), by) }
        if returned, let c = r.approval?.comment, !c.isEmpty { block([c], .yellow) }
        if let n = r.note, !n.isEmpty { Text("„" + n + "“").font(Typo.body).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true).padding(.horizontal, 4) }
        // Nur sagen, was wirklich geprüft wurde: ohne Prüfung steht hier nichts.
        if let c = r.check { checked(c, ProtectionData.Check.pick(r.lines) ?? []) }
        if r.endAt != nil {
            ProtocolKey(id: r.id, email: r.userEmail, day: String(r.startAt.prefix(10))) { loading in
                HStack(spacing: 14) {
                    Group { if loading { ProgressView().tint(Palette.ink) } else { Image(systemName: "checkmark.seal.fill").font(.mark(20, .semibold)) } }.frame(width: 28)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Protokoll mit Zertifikat")).font(.pt(17, .semibold))
                        Text(T("Zeiten, Prüfung und Siegel als PDF")).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    Spacer(minLength: 0)
                }
                .foregroundStyle(Palette.ink).padding(.horizontal, 16).frame(maxWidth: .infinity, minHeight: 64).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous)).contentShape(Rectangle())
            }
        }
    }

    /// Nellos Urteil: „Alles passt" oder wie viel auffällt, darunter jede geprüfte Einzelheit in einer Zeile, Auffälliges zuerst.
    @ViewBuilder private func checked(_ c: ProtectionData.Check, _ list: [Line]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                AvenIris(size: 30, mood: .idle, morphs: false).frame(width: 34, height: 34)
                Text(c.title ?? (findings.isEmpty ? T("Passt zum Plan") : T("Bitte ansehen"))).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 0)
            }
            if list.isEmpty {
                ForEach(findings, id: \.self) { detail($0, "finding") }
            } else {
                ForEach(Array(list.prefix(14).enumerated()), id: \.offset) { _, l in detail(l.text, l.level ?? "fact") }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    private func detail(_ text: String, _ level: String) -> some View {
        let odd = level == "finding"
        return HStack(alignment: .top, spacing: 12) {
            Image(systemName: odd ? "eye" : level == "note" ? "minus" : "checkmark").font(.mark(14, .semibold))
                .foregroundStyle(odd ? Palette.danger : level == "note" ? Palette.soft : Spark.blue).frame(width: 34).padding(.top, 2)
            Text(text).font(.pt(15, odd ? .semibold : .medium)).foregroundStyle(odd ? Palette.ink : Palette.soft).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }

    private func line(_ symbol: String, _ title: String, _ value: String) -> some View {
        HStack(spacing: 14) {
            Image(systemName: symbol).font(.mark(16, .semibold)).foregroundStyle(Palette.soft).frame(width: 28)
            Text(title).font(Typo.strong).foregroundStyle(Palette.ink)
            Spacer(minLength: 8)
            Text(value).font(Typo.strong).foregroundStyle(Palette.soft).lineLimit(1)
        }
        .padding(.horizontal, 16).frame(minHeight: 44)
    }
    private func block(_ list: [String], _ t: TagTone) -> some View {
        VStack(alignment: .leading, spacing: 6) { ForEach(list, id: \.self) { Text($0).font(.pt(15, .semibold)).foregroundStyle(t.ink).fixedSize(horizontal: false, vertical: true) } }
            .padding(14).frame(maxWidth: .infinity, alignment: .leading).background(t.wash, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }

    private func load() async {
        var hit: Row?
        if state.lens == .admin, !id.isEmpty {
            do {
                let r: Listing = try await state.api.get("api/admin/times", query: ["id": id])
                hit = r.times?.items.first { $0.id == id }
                offline = false
            } catch { offline = true }
        }
        if let hit {
            withAnimation(.schifta) { row = hit }
        } else {
            // Die eigene Schicht: was das Gerät schon weiß, frisch geholt.
            await state.refreshShifts()
            if let s = state.shifts.first(where: { $0.id == id }) ?? (id.isEmpty ? state.shifts.first(where: { $0.isDone && $0.approval?.status != nil }) : nil) {
                withAnimation(.schifta) {
                    row = Row(id: s.id, userEmail: state.me?.email, userName: state.me?.name, startAt: s.startAt, endAt: s.endAt, label: s.label, netMinutes: Int(s.netMs() / 60_000), breakMinutes: Int(s.breakMs() / 60_000),
                              approval: s.approval?.status.map { Row.Approval(status: $0, byName: nil, at: nil, comment: s.approval?.comment) }, note: s.note)
                    loaded = true
                }
                // Dieselbe Prüfung, die auch die Leitung sieht. Kommt sie nicht, fehlt nur der Abschnitt.
                if s.isDone, let c: Checked = try? await state.api.get("api/timesheet", query: ["shift": s.id, "check": "1"]), c.check != nil {
                    withAnimation(.schifta) { row?.check = c.check; row?.lines = c.lines }
                }
            }
        }
        withAnimation(.schifta) { loaded = true }
    }

    private func decide(_ d: String) {
        guard !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["decision": d, "ids": [row?.id ?? id]]
        if d == "zurueck" { b["comment"] = why.trimmingCharacters(in: .whitespaces) }
        let payload = b
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: payload)
                Haptics.notify(.success); mode = .rest; why = ""
                await load()
                state.livePulse += 1
            } catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }

    private func turn(_ m: Mode) { Haptics.select(); error = nil; withAnimation(.schifta) { mode = m } }

    /// Nachfragen geht als Nachricht im Chat raus, mit der Schicht davor. Die Zeit bleibt dabei offen.
    private func ask() {
        guard !busy, let r = row, let to = r.userEmail else { return }
        busy = true; error = nil
        let about = [(r.label ?? ""), ISODate.parse(r.startAt).map { Fmt.dayShort($0) } ?? "", Fmt.time(iso: r.startAt) + "–" + Fmt.time(iso: r.endAt)].filter { !$0.isEmpty }.joined(separator: ", ")
        let payload: [String: Any] = ["toEmail": to, "body": about + "\n" + question.trimmingCharacters(in: .whitespacesAndNewlines)]
        Task {
            do {
                let _: Ok = try await state.api.request("POST", "api/chat", body: payload)
                Haptics.notify(.success); question = ""
                withAnimation(.schifta) { mode = .rest }
                state.notice = T("Deine Frage steht im Chat.")
            } catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }
}
