import SwiftUI

// Der Tag in Stunden und Geld und der Verlauf jeder Schicht: `GET /api/timesheet`.
// Gleich wie DayWages.tsx und ShiftEvents.tsx im Web.

struct DayRow: Decodable, Identifiable, Equatable {
    struct Goodwill: Decodable, Equatable { var minutes: Int; var byName: String? }
    var id: String
    var email: String
    var name: String
    var label: String?
    var status: String?
    var startAt: String
    var endAt: String?
    var minutes: Int
    var goodwill: Goodwill?
    var roundTo: Int?
    var early: Int?
    var rate: Double?
    var wage: Double?
    var locked: Bool?
    /// Fürs Blatt des Tages (02.01.2027): Plan gegen Wirklichkeit, Pause, Freigabe, was an der Zeit geändert wurde.
    struct Approval: Decodable, Equatable { var status: String?; var at: String?; var byName: String?; var comment: String? }
    var breakMinutes: Int?
    var plannedStart: String?
    var plannedEnd: String?
    var plannedMinutes: Int?
    /// So viele Minuten weniger gearbeitet als geplant (ab 10 Minuten).
    var short: Int?
    var approval: Approval?
    var fixes: Int?
    var lateEntry: Bool?
    var offline: Bool?
    var tasksDone: Int?
    var tasksAll: Int?
}

struct DayRowsResponse: Decodable { var day: String?; var rows: LossyList<DayRow>?; var lead: Bool?; var total: Double? }

struct ShiftEventItem: Decodable, Equatable {
    var at: String
    var kind: String
    var title: String
    var text: String?
    var photo: String?
    var tone: Color {
        switch kind {
        case "start", "weiter", "freigabe": return Palette.good
        case "pause": return Color(hex: 0xB7ACA2)
        case "fahrt", "unterschrift": return Color(hex: 0x3A63A1)
        case "foto": return Color(hex: 0x8A6FC0)
        case "ende": return Palette.ink
        case "zurueck", "hinweis": return Color(hex: 0xD4462B)
        case "kulanz": return Color(hex: 0xC79A2B)
        default: return Palette.live
        }
    }
}

/// Verlauf einer Schicht als ein Band: Arbeit in der Farbe des Objekts, Pausen hell
/// dazwischen, Fotos und Erledigtes als Punkte darauf. Darunter nur, was sonst noch war.
/// Wann angefangen, pausiert und aufgehört wurde, liest man am Band, nicht in einer Liste.
struct ShiftEventsList: View {
    @EnvironmentObject private var state: AppState
    let id: String
    var email: String? = nil
    var label: String? = nil
    @State private var events: [ShiftEventItem]?
    @State private var grown = false
    private struct R: Decodable { var events: LossyList<ShiftEventItem>? }

    private struct Part: Identifiable { var id: Int; var from: Date; var to: Date; var pause: Bool; var minutes: Int { max(0, Int(to.timeIntervalSince(from) / 60)) } }
    private var tint: Color { (label ?? "").isEmpty ? Palette.live : SiteIconStore.shared.color(for: label ?? "") }

    private func when(_ iso: String) -> Date? { ISODate.parse(iso) }
    private var start: Date? { events?.first(where: { $0.kind == "start" }).flatMap { when($0.at) } }
    private var finish: Date? { events?.last(where: { $0.kind == "ende" }).flatMap { when($0.at) } }
    private var until: Date { finish ?? Date() }

    private var parts: [Part] {
        guard let start, let events else { return [] }
        var out: [Part] = []
        var at = start
        var resting = false
        for e in events where e.kind == "pause" || e.kind == "weiter" {
            guard let t = when(e.at), t >= at else { continue }
            out.append(Part(id: out.count, from: at, to: t, pause: resting))
            at = t
            resting = e.kind == "pause"
        }
        if until > at { out.append(Part(id: out.count, from: at, to: until, pause: resting)) }
        return out.filter { $0.to > $0.from }
    }
    private var marks: [ShiftEventItem] { (events ?? []).filter { ["foto", "aufgabe", "raum", "fahrt"].contains($0.kind) } }
    /// Alles, was das Band nicht schon zeigt.
    private var rest: [ShiftEventItem] { (events ?? []).filter { !["start", "pause", "weiter", "ende"].contains($0.kind) || !($0.text ?? "").isEmpty && $0.kind != "pause" } }

    private func short(_ m: Int) -> String { m < 60 ? "\(m) min" : m % 60 == 0 ? "\(m / 60) h" : "\(m / 60):\(String(format: "%02d", m % 60)) h" }
    private func symbol(_ k: String) -> String {
        switch k {
        case "foto": return "camera.fill"
        case "fahrt": return "car.fill"
        case "unterschrift": return "signature"
        case "freigabe": return "checkmark.seal.fill"
        case "zurueck": return "arrow.uturn.backward"
        case "hinweis": return "location.slash.fill"
        case "kulanz": return "gift.fill"
        case "start": return "play.fill"
        case "ende": return "text.bubble.fill"
        default: return "checkmark"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            if events != nil {
                if !parts.isEmpty { band }
                if !rest.isEmpty {
                    VStack(spacing: 14) { ForEach(Array(rest.enumerated()), id: \.offset) { _, e in line(e) } }
                }
            } else {
                RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Palette.fill).frame(height: 52)
            }
        }
        .task {
            let q = email.map { ["shift": id, "email": $0] } ?? ["shift": id]
            let r: R? = try? await state.api.get("api/timesheet", query: q)
            withAnimation(.schifta) { events = r?.events?.items ?? [] }
            withAnimation(.spring(response: 0.7, dampingFraction: 0.86).delay(0.05)) { grown = true }
        }
    }

    private var band: some View {
        VStack(spacing: 8) {
            GeometryReader { geo in
                let gap: CGFloat = 4
                let room = geo.size.width - gap * CGFloat(max(0, parts.count - 1))
                let total = max(1, until.timeIntervalSince(start ?? until))
                HStack(spacing: gap) {
                    ForEach(parts) { p in
                        let w: CGFloat = max(8, room * CGFloat(p.to.timeIntervalSince(p.from) / total))
                        piece(p, width: w).frame(width: grown ? w : 8)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                ForEach(Array(marks.enumerated()), id: \.offset) { _, m in
                    if let t = when(m.at) {
                        let x: CGFloat = min(geo.size.width - 13, max(13, geo.size.width * CGFloat(t.timeIntervalSince(start ?? t) / total)))
                        Image(systemName: symbol(m.kind)).font(.fixed(11, .heavy)).foregroundStyle(m.tone)
                            .frame(width: 26, height: 26).background(.white, in: Circle()).shadow(color: .black.opacity(0.2), radius: 4, y: 2)
                            .position(x: x, y: 0).opacity(grown ? 1 : 0)
                    }
                }
            }
            .frame(height: 52)
            .padding(.top, marks.isEmpty ? 0 : 14)
            HStack {
                Text(Fmt.time(start ?? until)).fixedSize()
                Spacer(minLength: 8)
                let rested = parts.filter(\.pause).reduce(0) { $0 + $1.minutes }
                if rested > 0 { Text(T("%@ Pause", short(rested))).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.92) }
                Spacer(minLength: 8)
                Text(finish == nil ? T("jetzt") : Fmt.time(until)).fixedSize()
            }
            .font(.pt(15, .bold)).foregroundStyle(Palette.ink)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(T("%@ bis %@", Fmt.time(start ?? until), finish == nil ? T("jetzt") : Fmt.time(until)))
    }

    private func piece(_ p: Part, width: CGFloat) -> some View {
        let shape = RoundedRectangle(cornerRadius: min(16, max(4, width / 2)), style: .continuous)
        return ZStack {
            if p.pause { shape.fill(tint.opacity(0.2)) }
            else { shape.fill(LinearGradient(colors: [tint.opacity(0.82), tint], startPoint: .topLeading, endPoint: .bottomTrailing)) }
            if width > 52 {
                Text(short(p.minutes)).font(.fixed(15, .heavy))
                    .foregroundStyle(p.pause ? tint : .white).lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, 6)
            } else if p.pause && width > 20 {
                Image(systemName: "cup.and.saucer.fill").font(.fixed(11, .bold)).foregroundStyle(tint)
            }
        }
        .frame(height: 52)
    }

    private func line(_ e: ShiftEventItem) -> some View {
        HStack(spacing: 13) {
            if let p = absoluteURL(e.photo) {
                AsyncImage(url: p) { $0.image?.resizable().scaledToFill() }
                    .frame(width: 48, height: 48).background(Palette.fill).clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            } else {
                Image(systemName: symbol(e.kind)).font(.fixed(17, .bold)).foregroundStyle(e.tone)
                    .frame(width: 48, height: 48).background(e.tone.opacity(0.14), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(e.title).font(Typo.strong).foregroundStyle(Palette.ink)
                if let t = e.text, !t.isEmpty { Text(t).font(Typo.small).foregroundStyle(Palette.soft) }
            }
            Spacer(minLength: 6)
            Text(Fmt.time(iso: e.at)).font(.pt(15, .semibold)).foregroundStyle(Palette.soft).fixedSize()
        }
        .accessibilityElement(children: .combine)
    }
}

/// Eine eigene Schicht im Stundenzettel: Objekt, Zeit, Dauer. Ein Tipp öffnet das Blatt der Schicht mit allem: geplant und tatsächlich,
/// Pause, Lohn, Freigabe, Verlauf, Protokoll (Stefan, 02.01.2027: „überall antippbar mit Fenster"). Vorher klappte nur der Verlauf auf.
struct ShiftLogRow: View {
    @EnvironmentObject private var state: AppState
    let shift: Shift
    @State private var open = false
    @State private var fixing = false
    private var returned: Bool { shift.approval?.status == "zurueck" }
    private var lost: Bool { (shift.label ?? "").trimmingCharacters(in: .whitespaces).isEmpty }
    private struct Ok: Decodable {}
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Button { Haptics.tap(); open = true } label: {
                HStack(spacing: 14) {
                    VStack(spacing: -2) {
                        Text(shift.startDate.map { $0.formatted(.dateTime.weekday(.short)) } ?? "").font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        Text(shift.startDate.map { $0.formatted(.dateTime.day()) } ?? "").font(.pt(20, .heavy)).tracking(-0.4).foregroundStyle(Palette.ink)
                    }
                    .frame(width: 34)
                    VStack(alignment: .leading, spacing: 8) {
                        HStack(alignment: .firstTextBaseline, spacing: 8) {
                            Text(lost ? T("Ohne Objekt") : shift.label ?? "").font(Typo.strong).foregroundStyle(Palette.ink)
                            if shift.approval?.status == "freigegeben" { Image(systemName: "checkmark").font(.mark(12, .heavy)).foregroundStyle(Palette.link).accessibilityLabel(T("Freigegeben")) }
                            Spacer(minLength: 4)
                            Text(Fmt.duration(ms: shift.netMs())).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize()
                        }
                        .lineLimit(1)
                        HStack(spacing: 9) {
                            Text(Fmt.time(iso: shift.startAt)).fixedSize()
                            DayTrack(from: shift.startAt, to: shift.endAt, tint: lost ? Palette.faint : SiteIconStore.shared.color(for: shift.label ?? ""))
                            Text(Fmt.time(iso: shift.endAt)).fixedSize()
                        }
                        .font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        if returned { Text(T("Zurückgegeben")).font(.pt(14, .semibold)).foregroundStyle(Palette.danger) }
                        // Noch nicht entschieden: das steht an der Zeile, damit klar ist, dass sie für den Lohn noch nicht zählt.
                        else if shift.isDone, shift.approval?.status == nil { Text(T("Wartet auf Freigabe")).font(.pt(14, .medium)).foregroundStyle(TagTone.yellow.ink) }
                    }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle()).accessibilityHint(T("Zeigt alles zu dieser Schicht"))
            // Zurückgeschickt: der Satz der Leitung und gleich darunter der Weg, es zu richten (Prüfung 31.12.2026, 15.6).
            if returned {
                if let c = shift.approval?.comment, !c.isEmpty {
                    Text("„" + c + "“").font(.pt(15, .medium)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                        .padding(.horizontal, 14).padding(.vertical, 11).frame(maxWidth: .infinity, alignment: .leading)
                        .background(Palette.danger.opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                }
                Button { Haptics.tap(); fixing = true } label: {
                    Text(T("Zeit korrigieren")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 42).background(Palette.fill, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
            // Alte Schichten ohne Objekt: hier gehört sie hin. Zurückgeschickte ordnet man im Blatt darüber zu.
            if lost, !returned, shift.approval?.status != "freigegeben", !state.sites.isEmpty {
                Menu {
                    ForEach(state.sites) { s in Button(s.name) { assign(s.name) } }
                } label: {
                    Text(T("Objekt zuordnen")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).frame(maxWidth: .infinity, minHeight: 42).background(Palette.fill, in: Capsule())
                }
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
        .sheet(isPresented: $fixing) { TimeFixSheet(shift: shift).presentationDetents([.fraction(0.76), .large]).schiftaSheet() }
        // Verlauf und Protokoll stehen jetzt im Blatt der Schicht, zusammen mit Plan, Lohn und Freigabe.
        .sheet(isPresented: $open, onDismiss: { Task { await state.refreshShifts() } }) { TimesheetDaySheet(id: shift.id).fittedSheet() }
    }
}

extension ShiftLogRow {
    private func assign(_ name: String) {
        Task {
            do {
                let _: Ok = try await state.api.request("PATCH", "api/shifts", body: ["id": shift.id, "action": "edit", "label": name])
                Haptics.notify(.success)
                await state.refreshShifts()
            } catch { state.notice = state.handle(error) }
        }
    }
}

/// Der Tag als feine Linie von 6 bis 20 Uhr (breiter, wenn früher oder später gearbeitet wurde), darin die gearbeitete Zeit.
struct DayTrack: View {
    let from: String
    var to: String? = nil
    var tint: Color = Palette.live
    @State private var grown = false
    private func hour(_ d: Date) -> Double {
        let c = Calendar.current.dateComponents([.hour, .minute], from: d)
        return Double(c.hour ?? 0) + Double(c.minute ?? 0) / 60
    }
    var body: some View {
        let a = hour(ISODate.parse(from) ?? Date())
        let raw = hour(to.flatMap { ISODate.parse($0) } ?? Date())
        // Über Mitternacht: die Linie läuft bis zum Tagesende.
        let b = raw < a ? 24 : raw
        let low = min(6, a), high = max(20, b)
        GeometryReader { g in
            let w = g.size.width, k = w / max(1, high - low)
            Capsule().fill(Palette.ink.opacity(0.07))
                .overlay(alignment: .leading) {
                    Capsule().fill(LinearGradient(colors: [tint.opacity(0.55), tint], startPoint: .leading, endPoint: .trailing))
                        .frame(width: grown ? max(7, min(w, k * (b - a))) : 7).offset(x: min(w - 7, k * (a - low)))
                }
        }
        .frame(height: 7).clipShape(Capsule())
        .onAppear { withAnimation(.spring(response: 0.8, dampingFraction: 0.86).delay(0.1)) { grown = true } }
        .accessibilityHidden(true)
    }
}

/// Für die Leitung: wer war heute wo, wie lange, was kostet es. Tage davor über die Reihe darüber.
struct DayWagesCard: View {
    @EnvironmentObject private var state: AppState
    /// Auf „Heute": nur, wenn schon jemand gearbeitet hat, ohne Tage.
    var home = false
    /// Auf „Heute" steht das ganze Team in dieser einen Karte (Stefan, 26.12.2026, 13:31): oben, wer arbeitet oder gearbeitet hat, darunter
    /// der Rest. Vorher standen dieselben Leute zweimal untereinander, in „Heute gearbeitet" und in „Team".
    var team: [OverviewMember] = []
    @State private var day = Calendar.current.startOfDay(for: Date())
    @State private var data: DayRowsResponse?
    /// Laden ging nicht und für diesen Tag steht nichts da.
    @State private var failed = false
    @State private var open = ""
    /// Aufgeklappte Person auf „Heute".
    @State private var who = ""
    @State private var busy = ""
    /// Das Blatt einer Schicht: geplant und tatsächlich, Freigabe, Verlauf.
    @State private var sheet: DayRow?

    private var rows: [DayRow] {
        (data?.rows?.items ?? []).filter { r in
            // Auf „Heute" zählt nur Arbeit an einem Objekt: ein Probelauf ohne Objekt ist kein Arbeitstag.
            (r.minutes > 0 || r.status != "done") && (!home || r.status != "done" || !(r.label ?? "").trimmingCharacters(in: .whitespaces).isEmpty)
        }
    }
    private var days: [Date] { (0..<14).reversed().compactMap { Calendar.current.date(byAdding: .day, value: -$0, to: Calendar.current.startOfDay(for: Date())) } }

    private var live: [OverviewMember] { team.filter { $0.active != nil } }
    private var rest: [OverviewMember] { team.filter { m in !rows.contains { $0.email.lowercased() == m.id } } }
    private var visible: Bool { !home || !rows.isEmpty || !live.isEmpty }

    var body: some View {
        VStack(spacing: 0) {
            if visible {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    // Im Stundenzettel ohne eigene Überschrift, der Titel steht schon oben.
                    if home || (data?.total ?? 0) > 0 { HStack(alignment: .firstTextBaseline) {
                        // Die Überschrift selbst führt ins Team; wer gerade arbeitet, sieht man am grünen Schein (Stefan, 26.12.2026, 23:38).
                        if home { NavigationLink { LiveView(embedded: true) } label: { Text(T("Team heute")).sectionHead().frame(minHeight: 44).contentShape(Rectangle()).padding(.vertical, -11) }.buttonStyle(PressStyle()).homeHead(.team) }
                        Spacer()
                        if !home, let t = data?.total, t > 0 { Text(Fmt.euro(t)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).contentTransition(.numericText(value: t)) }
                    } }
                    if !home { dayRow }
                    if home { today } else {
                        Card(padding: 8) {
                            VStack(spacing: 0) {
                                if data == nil, failed { unreachable }
                                else if data == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 90) }
                                else if rows.isEmpty { Text(T("An dem Tag hat niemand gearbeitet")).font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 80) }
                                ForEach(rows) { row($0) }
                            }
                        }
                    }
                }
            }
        }
        // Fängt jemand an oder hört auf, ist die Karte gleich auf dem neuen Stand.
        .task(id: Fmt.dayKey(day) + live.map(\.id).sorted().joined()) { await load() }
        .sheet(item: $sheet, onDismiss: { Task { await load() } }) { r in
            TimesheetDaySheet(id: r.id, email: r.email, known: r) { await load() }.fittedSheet()
        }
    }

    /// Ein Mensch, eine Zeile: alle Schichten des Tages zusammen (Stefan, 26.12.2026, 23:38: „bau das logischer"). Vorher stand jemand mit
    /// zwei Objekten doppelt da, und rechts wechselten Euro und Minuten.
    private struct Person: Identifiable {
        let id: String
        var rows: [DayRow]
        var name: String { rows.first?.name ?? "" }
        var live: Bool { rows.contains { $0.status != "done" } }
        var minutes: Int { rows.reduce(0) { $0 + $1.minutes + ($1.goodwill?.minutes ?? 0) } }
        var place: String {
            // Läuft gerade eine Schicht, zählt nur, wo die Person jetzt ist.
            let from = live ? rows.filter { $0.status != "done" } : rows
            var names: [String] = []
            for l in from.compactMap(\.label) where !l.isEmpty && !names.contains(l) { names.append(l) }
            return names.count > 1 ? T("%d Objekte", names.count) : names.first ?? ""
        }
    }
    private var people: [Person] {
        var out: [Person] = []
        for r in rows {
            let key = r.email.lowercased()
            if let i = out.firstIndex(where: { $0.id == key }) { out[i].rows.append(r) } else { out.append(Person(id: key, rows: [r])) }
        }
        return out.filter(\.live) + out.filter { !$0.live }
    }

    /// Auf „Heute" gebaut wie die Karte „5:28 Std. gearbeitet" darüber (Stefan, 27.12.2026, 12:09): groß die Stunden vom ganzen Team, darunter
    /// auf grauer Fläche wer gearbeitet hat, dann wer noch fehlt, am Schluss die Kosten.
    private var worked: Int { rows.reduce(0) { $0 + $1.minutes + ($1.goodwill?.minutes ?? 0) } }
    private var today: some View {
        let busyNow = max(live.count, people.filter(\.live).count)
        return DayCard(line: busyNow == 0 ? T("Gerade niemand im Einsatz") : T("%d von %d im Einsatz", busyNow, max(team.count, busyNow)),
                       number: worked >= 60 ? String(format: "%d:%02d", worked / 60, worked % 60) : "\(worked)", word: worked >= 60 ? T("Std. gearbeitet") : T("Min. gearbeitet"), icon: "team") {
            if data == nil, failed { unreachable.dayWell() }
            else if data == nil { ProgressView().frame(maxWidth: .infinity, minHeight: 64).dayWell() }
            if !people.isEmpty { VStack(spacing: 0) { ForEach(people) { person($0) } }.padding(.vertical, 4).dayWell() }
            if !rest.isEmpty { others }
            if let t = data?.total, t > 0 { sum(t) }
        }
    }

    /// Zu: wer, wo, wie lange. Offen: jede Schicht mit Uhrzeit und was sie kostet.
    private func person(_ p: Person) -> some View {
        let on = who == p.id
        return VStack(alignment: .leading, spacing: 0) {
            Button {
                Haptics.tap()
                withAnimation(.schifta) { who = on ? "" : p.id; open = !on && p.rows.count == 1 ? p.rows[0].id : "" }
            } label: {
                HStack(spacing: 12) {
                    Avatar(name: p.name, size: 40, email: p.id).background { if p.live { LiveHalo(size: 40) } }
                    VStack(alignment: .leading, spacing: 1) {
                        // Wo man selbst steht, heißt es „Ich" (Regel).
                        Text(Who.shown(p.name, p.id)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                        if !p.place.isEmpty { Text(p.place).font(.pt(14, .medium)).foregroundStyle(Palette.soft).contentTransition(.opacity) }
                    }
                    .lineLimit(1)
                    Spacer(minLength: 6)
                    Text(ShiftCard.brief(p.minutes)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize().contentTransition(.numericText())
                }
                .padding(.leading, 10).padding(.trailing, 16).padding(.vertical, 8).contentShape(Rectangle())
                .accessibilityElement(children: .ignore)
                .accessibilityLabel([Who.shown(p.name, p.id), p.live ? T("Arbeitet gerade") : "", p.place, Fmt.duration(ms: Double(p.minutes) * 60_000)].filter { !$0.isEmpty }.joined(separator: ", "))
            }
            .buttonStyle(PressStyle()).accessibilityAddTraits(.isButton)
            if on { ForEach(p.rows) { row($0, inner: true) }.padding(.leading, 50).padding(.trailing, 4).transition(.opacity) }
        }
    }

    /// Was der Tag kostet, beschriftet und am Schluss: erst die Menschen, dann die Rechnung. Die Stunden stehen schon groß oben.
    private func sum(_ t: Double) -> some View {
        HStack(alignment: .firstTextBaseline) {
            Text(T("Lohnkosten heute")).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
            Spacer(minLength: 8)
            Text(Fmt.euro(t)).font(.pt(17, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink).contentTransition(.numericText(value: t))
        }
        .lineLimit(1).padding(.horizontal, 16).padding(.top, 6).padding(.bottom, 4)
        .accessibilityElement(children: .combine)
    }

    /// Wer heute noch nicht dabei war: links die Namen auf derselben Kante wie die Gesichter darüber, rechts ihre Bilder.
    private var others: some View {
        let all = rest.map(\.displayName)
        let names = rest.map { Who.short($0.displayName, $0.email, among: all) }
        let line = names.count > 3 ? names.prefix(2).joined(separator: ", ") + " " + T("und %d weitere", names.count - 2) : names.joined(separator: ", ")
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 1) {
                Text(line).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(2)
                Text(T("Noch nicht im Einsatz")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
            }
            Spacer(minLength: 0)
            HStack(spacing: -9) { ForEach(rest.prefix(3)) { m in Avatar(name: m.displayName, size: 34, email: m.email) } }
        }
        .padding(.leading, 16).padding(.trailing, 14).padding(.vertical, 11).frame(maxWidth: .infinity).dayWell()
        .accessibilityElement(children: .combine)
    }

    private var dayRow: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 6) {
                    ForEach(days, id: \.self) { d in
                        let on = Calendar.current.isDate(d, inSameDayAs: day)
                        // Der alte Tag geht sofort weg: seine Zeiten dürfen nie unter dem neuen Datum stehen.
                        Button { guard !on else { return }; Haptics.select(); open = ""; withAnimation(.schifta) { day = d; data = nil; failed = false } } label: {
                            VStack(spacing: 2) {
                                Text(d.formatted(.dateTime.weekday(.short))).font(Typo.small)
                                Text(d.formatted(.dateTime.day())).font(Typo.section)
                            }
                            .foregroundStyle(on ? Palette.pickedInk : Palette.ink).frame(width: 52, height: 64)
                            .background(on ? Palette.picked : Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                        }
                        .buttonStyle(PressStyle()).id(d).accessibilityLabel(Fmt.dayLong(d)).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
                .padding(.horizontal, Metrics.pagePadding)
            }
            .padding(.horizontal, -Metrics.pagePadding)
            .onAppear { proxy.scrollTo(day, anchor: .trailing) }
        }
    }

    private func row(_ r: DayRow, inner: Bool = false) -> some View {
        return VStack(alignment: .leading, spacing: 12) {
            Button { Haptics.tap(); sheet = r } label: {
                // Zwei klare Zeilen (Stefan, 26.12.2026, 20:18: „cleaner"): Name und Zeit, darunter das Objekt ganz ausgeschrieben; rechts Geld
                // und Dauer. Ein Tipp öffnet das Blatt der Schicht (02.01.2027), dort stehen Tageslinie, Verlauf und die Freigabe.
                HStack(spacing: 13) {
                    if !inner { Avatar(name: r.name, size: 44, email: r.email).background { if r.status != "done" { LiveHalo(size: 44) } } }
                    VStack(alignment: .leading, spacing: 1) {
                        if inner {
                            Text((r.label ?? "").isEmpty ? T("Ohne Objekt") : r.label ?? "").font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            Text(Fmt.time(iso: r.startAt) + " – " + (r.endAt == nil ? T("jetzt") : Fmt.time(iso: r.endAt))).font(.pt(14, .medium)).foregroundStyle(r.endAt == nil ? Palette.link : Palette.soft).minimumScaleFactor(0.85)
                        } else {
                            HStack(alignment: .firstTextBaseline, spacing: 7) {
                                Text(Who.short(r.name, r.email, among: rows.map(\.name))).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).layoutPriority(1)
                                Text(Fmt.time(iso: r.startAt) + " – " + (r.endAt == nil ? T("jetzt") : Fmt.time(iso: r.endAt))).font(.pt(14, .medium)).foregroundStyle(r.endAt == nil ? Palette.link : Palette.soft).minimumScaleFactor(0.85)
                            }
                            if let l = r.label, !l.isEmpty { Text(l).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                        }
                    }
                    .lineLimit(1)
                    Spacer(minLength: 6)
                    VStack(alignment: .trailing, spacing: 1) {
                        Text(r.wage.map { Fmt.euro($0) } ?? Fmt.duration(ms: Double(r.minutes) * 60_000)).font(.pt(inner ? 15 : 17, .semibold)).tracking(-0.3).foregroundStyle(Palette.ink)
                        if r.wage != nil { Text(Fmt.duration(ms: Double(r.minutes + (r.goodwill?.minutes ?? 0)) * 60_000)).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
                    }
                    .lineLimit(1).fixedSize()
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel([r.name, r.label ?? "", T("%@ bis %@", Fmt.time(iso: r.startAt), r.endAt == nil ? T("jetzt") : Fmt.time(iso: r.endAt)), Fmt.duration(ms: Double(r.minutes) * 60_000)].filter { !$0.isEmpty }.joined(separator: ", "))
                .contentShape(Rectangle())
            }
            .buttonStyle(PressStyle())
            if r.early != nil || r.short != nil || (r.locked != true && r.goodwill != nil) { HStack(spacing: 8) {
                if let e = r.early { chip(T("%d min früher fertig", e), Palette.good) }
                // Deutlich weniger gearbeitet als geplant: die Leitung sieht es schon in der Liste.
                else if let n = r.short { chip(T("%@ weniger als geplant", ShiftCard.brief(n)), TagTone.yellow.ink) }
                if r.locked != true, r.goodwill != nil {
                    Button { round(r, "unround") } label: { Label(T("Aufgerundet"), systemImage: "checkmark").font(.pt(15, .bold)).foregroundStyle(Color(light: 0x8D6A12, dark: 0xEAC465)).padding(.horizontal, 14).frame(height: 38).background(Color(hex: 0xC79A2B).opacity(0.18), in: Capsule()) }
                        .buttonStyle(PressStyle()).disabled(busy == r.id).accessibilityHint(T("Nimmt das Aufrunden zurück"))
                }
            }
            .padding(.leading, inner ? 0 : 58) }
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
    }

    private func chip(_ t: String, _ c: Color) -> some View {
        Text(t).font(.pt(15, .bold)).foregroundStyle(c).padding(.horizontal, 12).frame(height: 32).background(c.opacity(0.14), in: Capsule())
    }

    private func load() async {
        let asked = day
        let r: DayRowsResponse? = try? await state.api.get("api/timesheet", query: ["day": Fmt.dayKey(asked)])
        guard !Task.isCancelled, asked == day else { return }
        withAnimation(.schifta) { if let r { data = r }; failed = r == nil }
    }

    private var unreachable: some View {
        Button { Haptics.tap(); failed = false; Task { await load() } } label: {
            VStack(spacing: 2) {
                Text(T("Gerade nicht erreichbar")).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(T("Noch einmal")).font(.pt(15, .semibold)).foregroundStyle(Palette.link)
            }
            .frame(maxWidth: .infinity, minHeight: 80).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func round(_ r: DayRow, _ action: String) {
        busy = r.id
        Task {
            do {
                _ = try await state.api.raw("POST", "api/timesheet", body: ["action": action, "shift": r.id, "email": r.email])
                Haptics.notify(.success)
            } catch { state.notice = state.handle(error) }
            await load()
            busy = ""
        }
    }
}

// MARK: - Stundensätze (Leitung)

/// Im Stundenzettel der Leitung: der Stundensatz je Person, so wie er im Arbeitsvertrag steht (Stefan, 02.01.2027: „Admin setzt ihn,
/// vertraglich, zusammen mit der Seite für Vertragsdokumente"). Ohne Vertrag legt die Leitung den Satz als Angebot fest, das die Person
/// in der App unterschreibt; mit Vertrag geht eine Änderung nur als Vorschlag, dem sie zustimmt (lib/amendments.ts). Von hier geht es
/// zu den Verträgen. Daten: `GET /api/protection` (nur Leitung). Lohndaten gehen nie an Nello oder ein Sprachmodell.
struct RatesCard: View {
    @EnvironmentObject private var state: AppState
    @State private var people: [ProtectionData.Person] = []
    /// Für wen schon ein Vorschlag wartet.
    @State private var waiting: Set<String> = []
    @State private var amend: ProtectionData.Person?
    @State private var offer: ProtectionData.Person?
    @State private var all = false

    private var shown: [ProtectionData.Person] {
        // Wer noch keinen Satz hat, steht oben: dort ist etwas zu tun.
        let list = people.sorted { a, b in (a.terms.rate == nil ? 0 : 1, a.name) < (b.terms.rate == nil ? 0 : 1, b.name) }
        return all ? list : Array(list.prefix(5))
    }

    var body: some View {
        VStack(spacing: 0) {
            if !people.isEmpty {
                VStack(alignment: .leading, spacing: Metrics.headingGap) {
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text(T("Stundensätze")).sectionHead()
                        Spacer(minLength: 8)
                        NavigationLink { ContractsNativeView() } label: {
                            Text(T("Verträge")).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule())
                                .frame(minHeight: 44).contentShape(Rectangle()).padding(.vertical, -4)
                        }
                        .buttonStyle(PressStyle())
                    }
                    VStack(spacing: 0) { ForEach(shown) { row($0) } }
                        .padding(.vertical, 6).cardGround(26).environment(\.onCard, true)
                    if people.count > 5 {
                        Button { withAnimation(.schifta) { all.toggle() } } label: {
                            Text(all ? T("Weniger zeigen") : T("Alle %d zeigen", people.count)).font(Typo.strong).foregroundStyle(Palette.soft).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                    }
                    Text(T("Der Satz steht im Arbeitsvertrag. Eine Änderung gilt erst, wenn die Person zustimmt.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.top, 10)
            }
        }
        .task { await load() }
        .sheet(item: $amend, onDismiss: { Task { await load() } }) { AmendSheet(person: $0) }
        .sheet(item: $offer, onDismiss: { Task { await load() } }) { p in EmploymentOfferSheet(email: p.email, name: p.name) }
    }

    private func row(_ p: ProtectionData.Person) -> some View {
        let open = waiting.contains(p.email)
        return HStack(spacing: 12) {
            Avatar(name: p.name, size: 40, email: p.email, live: false)
            VStack(alignment: .leading, spacing: 1) {
                Text(state.shownName(p.name, p.email)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                Text(line(p, open)).font(.pt(14, .medium)).foregroundStyle(p.terms.rate == nil ? Palette.danger : Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
            }
            Spacer(minLength: 6)
            if let r = p.terms.rate {
                Text(Fmt.euro(r)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).monospacedDigit().lineLimit(1).fixedSize()
                if !open { small(T("Ändern")) { amend = p } }
            } else {
                small(T("Festlegen")) { offer = p }
            }
        }
        .padding(.horizontal, 14).padding(.vertical, 8)
    }

    private func line(_ p: ProtectionData.Person, _ open: Bool) -> String {
        if p.terms.rate == nil { return p.terms.state == "angeboten" ? T("Angebot wartet auf Unterschrift") : T("Noch kein Vertrag") }
        if open { return T("Änderung wartet auf Zustimmung") }
        if let n = p.terms.next { return T("Ab %1$@: %2$@", Say.day(n.from), Money.eur(n.hourlyRate)) }
        let kind = Say.kind(p.terms.kind)
        return kind.isEmpty ? T("je Stunde, laut Vertrag") : kind + ", " + T("je Stunde")
    }

    private func small(_ title: String, _ run: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); run() } label: {
            Text(title).font(.pt(15, .semibold)).foregroundStyle(Palette.smallKeyGlyph).lineLimit(1).fixedSize()
                .padding(.horizontal, 14).frame(height: 36).background(Palette.smallKey, in: Capsule()).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func load() async {
        guard state.lens == .admin, let d: ProtectionData = try? await state.api.get("api/protection") else { return }
        withAnimation(.schifta) {
            people = d.people?.items ?? []
            waiting = Set((d.changes?.items ?? []).filter { $0.status == "offen" }.map(\.email))
        }
    }
}
