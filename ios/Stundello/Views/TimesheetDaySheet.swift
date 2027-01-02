import SwiftUI

// MARK: - Blatt einer Schicht aus dem Stundenzettel (`GET /api/timesheet?shift=&row=1&check=1`)
//
// Stefan, 02.01.2027: „Stundenzettel: überall antippbar mit Fenster; Admin sieht, wenn zu wenig Stunden, was vorgefallen ist, Details,
// Protokolle" und „Zeiten freigeben: nirgends kann ich freigeben. Über das Schicht-Blatt freigeben." Ein Tipp auf einen Eintrag öffnet
// dieses Blatt: geplant und tatsächlich, Pause, Lohn, Stand der Freigabe, was die Prüfung sagt, der Verlauf und das Protokoll.
// Die Leitung gibt hier frei oder schickt zurück; die Person sieht, ob ihre Zeit wartet, freigegeben oder zurückgegeben ist, mit Grund.

/// Stand der Freigabe einer Zeit, überall dieselben Worte und Farben: wartet gelb, freigegeben grün, zurückgegeben rot.
enum ApprovalSay {
    static func tone(_ status: String?) -> TagTone { status == "freigegeben" ? .green : status == "zurueck" ? .red : .yellow }
    static func word(_ status: String?) -> String { status == "freigegeben" ? T("Freigegeben") : status == "zurueck" ? T("Zurückgegeben") : T("Wartet auf Freigabe") }
    /// Wozu die Freigabe da ist, in einer Zeile.
    static var why: String { T("Die Leitung prüft jede Zeit. Für den Lohn zählen nur freigegebene Zeiten.") }
}

/// Das Schild mit dem Stand der Freigabe.
struct ApprovalTag: View {
    let status: String?
    var body: some View {
        let tone = ApprovalSay.tone(status)
        Text(ApprovalSay.word(status)).font(.pt(14, .semibold)).lineLimit(1).fixedSize()
            .foregroundStyle(tone.ink).padding(.horizontal, 10).frame(height: 26).background(tone.fill, in: Capsule())
    }
}

/// Der Kasten „Freigabe": Stand, wer entschieden hat und wann, der Grund beim Zurückgeben und der eine Satz, wozu das alles da ist.
struct ApprovalCard: View {
    let approval: DayRow.Approval?
    /// Läuft die Schicht noch, gibt es nichts freizugeben.
    var running = false

    var body: some View {
        let status = approval?.status, tone = ApprovalSay.tone(status)
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 10) {
                Image(systemName: status == "freigegeben" ? "checkmark" : status == "zurueck" ? "arrow.uturn.backward" : "clock").font(.mark(15, .bold)).foregroundStyle(tone.ink).frame(width: 24)
                Text(running ? T("Läuft noch") : ApprovalSay.word(status)).font(.pt(17, .semibold)).foregroundStyle(tone.ink).lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 0)
            }
            if let line = who { Text(line).font(.pt(15, .medium)).foregroundStyle(tone.ink).opacity(0.86).fixedSize(horizontal: false, vertical: true) }
            if status == "zurueck", let c = approval?.comment, !c.isEmpty {
                Text("„" + c + "“").font(.pt(15, .semibold)).foregroundStyle(tone.ink).fixedSize(horizontal: false, vertical: true)
            }
            if status != "freigegeben" {
                Text(running ? T("Nach dem Beenden prüft die Leitung die Zeit. Für den Lohn zählen nur freigegebene Zeiten.") : ApprovalSay.why)
                    .font(.pt(14, .medium)).foregroundStyle(tone.ink).opacity(0.8).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .background(tone.wash, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    private var who: String? {
        guard let a = approval, let status = a.status else { return nil }
        let day = ISODate.parse(a.at).map { Fmt.dayMonth($0) + ", " + Fmt.time($0) } ?? ""
        let by = a.byName ?? ""
        if status == "freigegeben" { return by.isEmpty ? (day.isEmpty ? T("Zählt für den Lohn.") : day) : T("Von %@", by) + (day.isEmpty ? "" : ", " + day) }
        return by.isEmpty ? (day.isEmpty ? nil : day) : T("Von %@", by) + (day.isEmpty ? "" : ", " + day)
    }
}

private struct DaySheetData: Decodable {
    var events: LossyList<ShiftEventItem>?
    var label: String?
    var row: DayRow?
    var check: ProtectionData.Check?
    var lines: [String: [ShiftProofSheet.Line]]?
}

struct TimesheetDaySheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let id: String
    /// Person der Schicht; ohne Angabe die eigene.
    var email: String? = nil
    /// Was die Liste schon weiß: steht sofort da, bis die Antwort kommt.
    var known: DayRow? = nil
    /// Nach einer Entscheidung lädt die Seite darunter neu.
    var changed: () async -> Void = {}

    @State private var data: DaySheetData?
    @State private var failed = false
    @State private var busy = false
    @State private var error: String?
    @State private var returning = false
    @State private var why = ""
    @State private var fixing: Shift?
    private struct Ok: Decodable {}

    private var row: DayRow? { data?.row ?? known }
    private var mine: Bool { (email ?? row?.email ?? state.me?.email ?? "").lowercased() == (state.me?.email ?? "").lowercased() }
    private var lead: Bool { state.lens == .admin }
    private var done: Bool { row?.status == "done" }
    /// Über die eigene Zeit entscheidet eine eingeladene Leitung nicht selbst, nur die Inhaberin.
    private var canDecide: Bool { lead && done && row?.approval == nil && (!mine || state.company?.isOwner == true) }
    /// Die eigene, zurückgegebene Zeit lässt sich hier richten.
    private var fixable: Shift? {
        guard mine, row?.approval?.status == "zurueck" else { return nil }
        return state.shifts.first { $0.id == id }
    }
    private var site: String { (row?.label ?? data?.label ?? "").trimmingCharacters(in: .whitespaces) }
    private func filled(_ t: String) -> Bool { t.trimmingCharacters(in: .whitespaces).count >= 3 }

    var body: some View {
        FootScroll {
            VStack(alignment: .leading, spacing: 14) {
                if let r = row { content(r) }
                else if failed { EmptyState(title: T("Gerade nicht erreichbar"), text: T("Schließ das Blatt und versuch es gleich noch einmal.")) }
                else { ProgressView().frame(maxWidth: .infinity, minHeight: 220) }
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger).padding(14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
        } foot: {
            if canDecide {
                if returning {
                    HStack(spacing: 10) {
                        key(T("Abbrechen"), main: false) { withAnimation(.schifta) { returning = false; error = nil } }
                        key(T("Senden"), main: true) { decide("zurueck") }.disabled(!filled(why) || busy)
                    }
                } else {
                    HStack(spacing: 10) {
                        key(T("Zurückschicken"), main: false) { Haptics.select(); withAnimation(.schifta) { returning = true } }
                        key(T("Freigeben"), main: true) { decide("freigegeben") }.disabled(busy)
                    }
                }
            } else if let s = fixable {
                key(T("Zeit korrigieren"), main: true) { fixing = s }
            }
        }
        .sheetGround()
        .task { await load() }
        .sheet(item: $fixing, onDismiss: { Task { await load(); await changed() } }) { s in TimeFixSheet(shift: s).presentationDetents([.fraction(0.76), .large]).schiftaSheet() }
    }

    private func key(_ title: String, main: Bool, _ run: @escaping () -> Void) -> some View {
        Button(action: run) {
            Text(title).font(Typo.strong).foregroundStyle(main ? Palette.keyGlyph : Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
                .frame(maxWidth: .infinity, minHeight: 48).background(main ? Palette.action : Palette.fill, in: Capsule()).contentShape(Capsule())
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Inhalt

    @ViewBuilder private func content(_ r: DayRow) -> some View {
        head(r)
        if returning {
            TextField(T("Was soll geändert werden?"), text: $why, axis: .vertical).lineLimit(2...8).fieldStyle().transition(.opacity)
        }
        ApprovalCard(approval: r.approval, running: !done)
        planCard(r)
        if let rate = r.rate, let wage = r.wage { wageCard(r, rate, wage) }
        if let c = data?.check { checked(c) }
        notes(r)
        VStack(alignment: .leading, spacing: 10) {
            Text(T("Verlauf")).font(.pt(15, .semibold)).foregroundStyle(Palette.soft)
            ShiftEventsList(id: r.id, email: mine ? nil : r.email, label: r.label)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        if done {
            ProtocolKey(id: r.id, email: mine ? nil : r.email, day: String(r.startAt.prefix(10))) { loading in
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

    /// Oben: Objekt oder Person, der Tag, groß die Arbeitszeit und von wann bis wann.
    private func head(_ r: DayRow) -> some View {
        let day = ISODate.parse(r.startAt).map { Fmt.dayLong($0) } ?? ""
        let worked = r.minutes + (r.goodwill?.minutes ?? 0)
        let until: String = r.endAt == nil ? T("jetzt") : Fmt.time(iso: r.endAt)
        let own = mine || !lead
        let place: String = site.isEmpty ? T("Ohne Objekt") : site
        return VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 12) {
                if own {
                    if !site.isEmpty { SitePhotoBadge(name: site, size: 50) }
                } else {
                    Avatar(name: r.name, size: 50, email: r.email, live: false)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(own ? place : state.shownName(r.name, r.email)).font(.pt(20, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                    Text(own ? day : place + ", " + day).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 0)
            }
            HStack(alignment: .firstTextBaseline, spacing: 10) {
                Text(ShiftCard.brief(worked)).font(.fixed(34, .heavy)).tracking(-1).monospacedDigit().foregroundStyle(Palette.ink)
                Spacer(minLength: 0)
                Text(Fmt.time(iso: r.startAt) + " – " + until).font(.pt(17, .semibold)).monospacedDigit().foregroundStyle(Palette.soft)
            }
            .lineLimit(1).minimumScaleFactor(0.8)
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .background { SunkGround(radius: 26) }
        .accessibilityElement(children: .combine)
    }

    /// Geplant gegen tatsächlich, mit der Pause und dem Unterschied in einem Satz.
    private func planCard(_ r: DayRow) -> some View {
        let planned = r.plannedMinutes, pause = r.breakMinutes ?? 0
        var rows: [(String, String)] = []
        if let a = r.plannedStart, let b = r.plannedEnd {
            let span: String = a + " – " + b
            let long: String = planned.map { ", " + ShiftCard.brief($0) } ?? ""
            rows.append((T("Geplant"), span + long))
        } else {
            rows.append((T("Geplant"), T("Stand nicht im Plan")))
        }
        let until: String = r.endAt == nil ? T("jetzt") : Fmt.time(iso: r.endAt)
        let real: String = Fmt.time(iso: r.startAt) + " – " + until
        rows.append((T("Tatsächlich"), real + ", " + ShiftCard.brief(r.minutes)))
        rows.append((T("Pause"), pause > 0 ? ShiftCard.brief(pause) : T("Keine")))
        if let g = r.goodwill { rows.append((T("Aufgerundet"), "+" + ShiftCard.brief(g.minutes))) }
        if let all = r.tasksAll, all > 0 { rows.append((T("Aufgaben"), T("%d von %d", r.tasksDone ?? 0, all))) }
        return VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(rows.enumerated()), id: \.offset) { _, x in
                HStack(alignment: .firstTextBaseline, spacing: 14) {
                    Text(x.0).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    Spacer(minLength: 0)
                    Text(x.1).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).multilineTextAlignment(.trailing).monospacedDigit()
                }
            }
            if let d = diff(r) {
                HStack(alignment: .top, spacing: 10) {
                    Image(systemName: d.tone == .green ? "checkmark" : "exclamationmark").font(.mark(13, .bold)).foregroundStyle(d.tone.ink).frame(width: 18).padding(.top, 2)
                    Text(d.text).font(.pt(15, .semibold)).foregroundStyle(d.tone.ink).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 0)
                }
                .padding(.horizontal, 12).padding(.vertical, 10).background(d.tone.wash, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }

    /// Weniger als geplant fällt auf (gelb), mehr steht ruhig da, sonst passt es.
    private func diff(_ r: DayRow) -> (text: String, tone: TagTone)? {
        guard done, let planned = r.plannedMinutes else { return nil }
        if let s = r.short { return (T("%@ weniger als geplant", ShiftCard.brief(s)), .yellow) }
        let more = r.minutes - planned
        if more >= 10 { return (T("%@ länger als geplant", ShiftCard.brief(more)), .blue) }
        return (T("Passt zum Plan"), .green)
    }

    /// Stunden mal Stundenlohn, und ob der Betrag schon zählt.
    private func wageCard(_ r: DayRow, _ rate: Double, _ wage: Double) -> some View {
        let paid = r.minutes + (r.goodwill?.minutes ?? 0)
        return VStack(alignment: .leading, spacing: 4) {
            Text(T("Lohn")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            Text(ShiftCard.brief(paid) + " × " + Fmt.euro(rate) + " = " + T("%@ brutto", Fmt.euro(wage))).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
            Text(r.approval?.status == "freigegeben" ? T("Stundenlohn laut Vertrag. Freigegeben, zählt für den Lohn.") : T("Stundenlohn laut Vertrag. Zählt, sobald die Zeit freigegeben ist."))
                .font(.pt(14, .medium)).foregroundStyle(Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    /// Was die Prüfung von Ort, Zeit und Pause sagt: derselbe Wortlaut wie bei der Leitung.
    private func checked(_ c: ProtectionData.Check) -> some View {
        let list = ProtectionData.Check.pick(data?.lines) ?? []
        let found = c.findings.isEmpty ? c.points.filter { $0.level == "hinweis" }.map { Say.point($0) } : c.findings
        return VStack(alignment: .leading, spacing: 10) {
            Text(c.title ?? (found.isEmpty ? T("Passt zum Plan") : T("Bitte ansehen"))).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85)
            if list.isEmpty {
                ForEach(found, id: \.self) { detail($0, "finding") }
            } else {
                ForEach(Array(list.prefix(12).enumerated()), id: \.offset) { _, l in detail(l.text, l.level ?? "fact") }
            }
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading).background(Palette.fill, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
    private func detail(_ text: String, _ level: String) -> some View {
        let odd = level == "finding"
        return HStack(alignment: .top, spacing: 12) {
            Image(systemName: odd ? "eye" : level == "note" ? "minus" : "checkmark").font(.mark(14, .semibold))
                .foregroundStyle(odd ? Palette.danger : level == "note" ? Palette.soft : Spark.blue).frame(width: 22).padding(.top, 2)
            Text(text).font(.pt(15, odd ? .semibold : .medium)).foregroundStyle(odd ? Palette.ink : Palette.soft).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
        }
        .accessibilityElement(children: .combine)
    }

    /// Kleine Vermerke: nachgetragen, ohne Netz, korrigiert, früher fertig.
    @ViewBuilder private func notes(_ r: DayRow) -> some View {
        let marks: [String] = [r.lateEntry == true ? T("Nachgetragen") : "", r.offline == true ? T("Ohne Netz erfasst") : "",
                               (r.fixes ?? 0) > 0 ? ((r.fixes ?? 0) == 1 ? T("1 Korrektur") : T("%d Korrekturen", r.fixes ?? 0)) : "",
                               r.early.map { T("%d min früher fertig", $0) } ?? ""].filter { !$0.isEmpty }
        if !marks.isEmpty {
            WrapRow(spacing: 8) {
                ForEach(marks, id: \.self) { m in
                    Text(m).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 12).frame(height: 30).background(Palette.wellKey, in: Capsule())
                }
            }
        }
    }

    // MARK: Laden und entscheiden

    private func load() async {
        var q: [String: String] = ["shift": id, "row": "1", "check": "1"]
        if let email, !mine { q["email"] = email }
        do {
            let d: DaySheetData = try await state.api.get("api/timesheet", query: q)
            withAnimation(.schifta) { data = d }
            failed = false
        } catch { failed = data == nil && known == nil }
    }

    private func decide(_ decision: String) {
        guard !busy else { return }
        busy = true; error = nil
        var b: [String: Any] = ["decision": decision, "ids": [id]]
        if decision == "zurueck" { b["comment"] = why.trimmingCharacters(in: .whitespaces) }
        let payload = b
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: payload)
                Haptics.notify(.success)
                withAnimation(.schifta) { returning = false }
                why = ""
                await load()
                await changed()
                state.livePulse += 1
            } catch { Haptics.notify(.error); self.error = state.handle(error) }
            busy = false
        }
    }
}

// MARK: - Freigabe im Schicht-Blatt

/// Im Blatt eines Einsatzes (`ShiftDetailSheet`): ist die Schicht dazu beendet, steht hier ihr Stand. Die Leitung gibt sie von hier frei
/// oder schickt sie zurück, ein Tipp auf den Kasten öffnet alles zur Schicht. Die Person sieht: wartet, freigegeben oder zurückgegeben
/// mit Grund.
struct ShiftApprovalBlock: View {
    @EnvironmentObject private var state: AppState
    let entry: ScheduleEntry
    /// Objekt des Einsatzes.
    let site: String
    @State private var row: DayRow?
    @State private var open: DayRow?
    @State private var busy = false
    private struct Ok: Decodable {}

    private var mail: String { (entry.userEmail ?? state.me?.email ?? "").lowercased() }
    private var mine: Bool { mail == (state.me?.email ?? "").lowercased() }
    private var lead: Bool { state.lens == .admin }
    private var canDecide: Bool { lead && row?.status == "done" && row?.approval == nil && (!mine || state.company?.isOwner == true) }

    var body: some View {
        VStack(spacing: 0) {
            if let r = row, r.status == "done" {
                VStack(alignment: .leading, spacing: 10) {
                    Button { Haptics.tap(); open = r } label: {
                        VStack(alignment: .leading, spacing: 8) {
                            HStack(alignment: .firstTextBaseline, spacing: 8) {
                                Text(T("Gearbeitet")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                                Spacer(minLength: 0)
                                Text(span(r)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).monospacedDigit().lineLimit(1).minimumScaleFactor(0.8)
                            }
                            if let s = r.short {
                                Text(T("%@ weniger als geplant", ShiftCard.brief(s))).font(.pt(14, .semibold)).foregroundStyle(TagTone.yellow.ink)
                            }
                            ApprovalCard(approval: r.approval)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).accessibilityHint(T("Zeigt alles zu dieser Schicht"))
                    if canDecide {
                        HStack(spacing: 10) {
                            Button { Haptics.tap(); open = r } label: {
                                Text(T("Zurückschicken")).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.85).frame(maxWidth: .infinity, minHeight: 48).background(Palette.fill, in: Capsule()).contentShape(Capsule())
                            }
                            Button { approve(r) } label: {
                                Group { if busy { ProgressView().tint(Palette.keyGlyph) } else { Text(T("Zeit freigeben")) } }
                                    .font(Typo.strong).foregroundStyle(Palette.keyGlyph).lineLimit(1).minimumScaleFactor(0.85).frame(maxWidth: .infinity, minHeight: 48).background(Palette.action, in: Capsule()).contentShape(Capsule())
                            }
                        }
                        .buttonStyle(PressStyle()).disabled(busy)
                    }
                }
                .padding(16).frame(maxWidth: .infinity, alignment: .leading).cardGround(24).environment(\.onCard, true)
            }
        }
        .task(id: entry.id) { await load() }
        .sheet(item: $open, onDismiss: { Task { await load() } }) { r in
            TimesheetDaySheet(id: r.id, email: mine ? nil : r.email, known: r) { await load() }.fittedSheet()
        }
    }

    /// Die Schicht zu diesem Einsatz: selber Tag, selbe Person, selbes Objekt; bei mehreren die, deren Beginn am nächsten liegt.
    private func load() async {
        guard let day = entry.date, day <= Fmt.dayKey(Date()) else { return }
        var q: [String: String] = ["day": day]
        if !lead || mine { q["mine"] = "1" }
        guard let r: DayRowsResponse = try? await state.api.get("api/timesheet", query: q) else { return }
        let name = site.trimmingCharacters(in: .whitespaces).lowercased()
        let hits = (r.rows?.items ?? []).filter { $0.email.lowercased() == mail && ($0.label ?? "").trimmingCharacters(in: .whitespaces).lowercased() == name }
        let want = ShiftCard.minutes(entry.startTime) ?? 0
        let best = hits.min { a, b in abs(minute(a.startAt) - want) < abs(minute(b.startAt) - want) }
        withAnimation(.schifta) { row = best }
    }
    private func span(_ r: DayRow) -> String {
        let times: String = Fmt.time(iso: r.startAt) + " – " + Fmt.time(iso: r.endAt)
        return times + ", " + ShiftCard.brief(r.minutes)
    }
    private func minute(_ iso: String) -> Int {
        guard let d = ISODate.parse(iso) else { return 0 }
        let c = Calendar.current.dateComponents([.hour, .minute], from: d)
        return (c.hour ?? 0) * 60 + (c.minute ?? 0)
    }

    private func approve(_ r: DayRow) {
        guard !busy else { return }
        busy = true
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/admin/times", body: ["decision": "freigegeben", "ids": [r.id]])
                Haptics.notify(.success)
                await load()
                state.livePulse += 1
            } catch { state.notice = state.handle(error) }
            busy = false
        }
    }
}
