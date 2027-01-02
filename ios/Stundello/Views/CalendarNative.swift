import SwiftUI

// MARK: - Modelle (`GET /api/admin/calendar`, `GET /api/schedule`)

struct CalShift: Decodable, Identifiable, Equatable {
    var id: String
    var date: String?
    var startAt: String?
    var endAt: String?
    var status: String?
    var label: String?
}

struct CalMember: Decodable, Identifiable, Equatable {
    var name: String?
    var email: String
    var role: String?
    var entries: [ScheduleEntry]?
    var shifts: [CalShift]?
    var id: String { email.lowercased() }
    var displayName: String { (name?.isEmpty == false ? name : nil) ?? email }
}

struct CalResponse: Decodable {
    var members: [CalMember]?
    var workdays: [Int]?
    var me: String?
}

private struct CalItem: Identifiable {
    let id: String
    let entry: ScheduleEntry
    let member: CalMember?
}

/// Eine Karte im Tag: ein Einsatz oder dieselbe Schicht für mehrere.
private struct CalGroup: Identifiable {
    let items: [CalItem]
    var id: String { items[0].id }
}

private struct AbsencesList: Decodable { var absences: [AbsenceEntry]? }

/// Kalender nativ (Mitarbeit und Leitung): Monat, Woche, Tag. Die Leitung sieht das
/// ganze Team mit Fotos, filtert nach Person und plant Einsätze; Mitarbeit sieht den
/// eigenen Plan. Abwesenheiten stehen mit drin.
struct CalendarNativeView: View {
    @EnvironmentObject private var state: AppState
    @ObservedObject private var missing = AusfallStore.shared
    enum Mode: Int, CaseIterable {
        case list, day, week, month
        var title: String { switch self { case .list: return T("Liste"); case .day: return T("Tag"); case .week: return T("Woche"); case .month: return T("Monat") } }
        var symbol: String { switch self { case .list: return "list.bullet"; case .day: return "calendar.day.timeline.left"; case .week: return "calendar"; case .month: return "square.grid.3x3" } }
    }

    @Binding var mode: Mode
    /// Richtung des letzten Wechsels: von dort schiebt sich der neue Monat herein.
    @State private var ahead = true
    @State private var selected = Date()
    @State private var members: [CalMember] = []
    @State private var absences: [AbsenceEntry] = []
    /// Sicht der Kraft: wer am selben Einsatz mit dabei ist, je Einsatz (Stefan, 31.12.2026, 12:06).
    @State private var crews: [String: [CalMember]] = [:]
    @State private var filter: String?
    @State private var showNew = false
    @State private var awayNew = false
    @State private var quickPlanning = false
    @State private var detail: ShiftTarget?
    @State private var decide: AusfallItem?
    /// Leitung tippt einen Einsatz im Team an: genau diese Schicht, zum Ändern oder Absagen (Stefan, 02.01.2027, Punkt 26).
    @State private var edit: ScheduleEntry?
    /// Eben eingeplant oder geändert: die Zeile trägt kurz „Eingeplant" (Punkt 57).
    @State private var fresh: String?
    /// Wochenband: der Tag ganz links. Es läuft stufenlos weiter, statt Woche für Woche zu blättern (Stefan, 26.12.2026, 11:07).
    @State private var lead: String?
    /// Feiertage der Region (Tag → Name), je Jahr geladen.
    @State private var holidays: [String: String] = [:]

    private var isLead: Bool { state.lens == .admin }
    private var cal: Calendar { var c = Calendar(identifier: .gregorian); c.firstWeekday = 2; return c }

    // MARK: Daten je Tag

    private var items: [CalItem] {
        var out: [CalItem] = []
        if isLead {
            for m in members where filter == nil || m.email.lowercased() == filter {
                // Der Einsatz gehört der Person, nicht der Leitung: ohne ihre Adresse sucht der Server bei der Leitung
                // und meldet „Diesen Einsatz gibt es nicht mehr" (Stefan, 30.12.2026, 05:02).
                for e in m.entries ?? [] { var own = e; if own.userEmail == nil { own.userEmail = m.email }; out.append(CalItem(id: m.id + e.id, entry: own, member: m)) }
            }
        } else {
            for e in state.schedule { out.append(CalItem(id: e.id, entry: e, member: nil)) }
        }
        return out
    }

    private func items(on key: String) -> [CalItem] {
        items.filter { $0.entry.date == key }.sorted { ($0.entry.startTime ?? "") < ($1.entry.startTime ?? "") }
    }

    /// Dieselbe Schicht für mehrere (gleicher Tag, gleiches Objekt, gleiche Arbeit, gleiche Zeit) ist EINE Karte mit allen Namen
    /// (Stefan, 31.12.2026, 02:21: zwei gleiche Karten mit „zu zweit" versteht man nicht).
    private func cards(on key: String) -> [CalGroup] {
        var out: [[CalItem]] = []
        for item in items(on: key) {
            if let at = out.firstIndex(where: { same($0[0], item) }) { out[at].append(item) } else { out.append([item]) }
        }
        return out.map { CalGroup(items: $0) }
    }

    private func same(_ a: CalItem, _ b: CalItem) -> Bool {
        guard let m = a.member, let n = b.member, m.id != n.id else { return false }
        let x = a.entry, y = b.entry
        if x.request?.status == "offen" || y.request?.status == "offen" { return false }
        // Fehlt nur einer von beiden, braucht er seine eigene Karte mit seiner Farbe.
        if missing.item(x, m.email)?.tag != missing.item(y, n.email)?.tag { return false }
        let place = (x.label ?? x.title ?? "").lowercased()
        if place.isEmpty || place != (y.label ?? y.title ?? "").lowercased() { return false }
        if x.startTime != y.startTime || x.endTime != y.endTime { return false }
        // Steht die Arbeit nur bei einem dabei, ist es trotzdem dieselbe Schicht (Stefan, 31.12.2026, 11:16: zweimal Injoy untereinander).
        func fits(_ a: String, _ b: String) -> Bool { a.isEmpty || b.isEmpty || a == b }
        return fits(work(x), work(y)) && fits(x.note ?? "", y.note ?? "") && (x.employerName ?? "") == (y.employerName ?? "")
    }

    /// Was zu tun ist; steht dort nur das Objekt selbst, ist es leer.
    private func work(_ e: ScheduleEntry) -> String {
        let t = (e.title ?? "").trimmingCharacters(in: .whitespaces)
        return t.lowercased() == (e.label ?? "").trimmingCharacters(in: .whitespaces).lowercased() ? "" : t
    }

    private func absences(on key: String) -> [AbsenceEntry] {
        absences.filter { filter == nil || ($0.userEmail ?? "").lowercased() == filter }.filter { $0.status != "abgelehnt" && $0.from <= key && $0.to >= key }
    }

    private func key(_ d: Date) -> String { Fmt.dayKey(d) }

    // MARK: Gitter

    private var monthStart: Date { cal.date(from: cal.dateComponents([.year, .month], from: selected)) ?? selected }

    private var monthDays: [Date?] {
        guard let range = cal.range(of: .day, in: .month, for: monthStart) else { return [] }
        let weekday = (cal.component(.weekday, from: monthStart) + 5) % 7  // Montag = 0
        var days: [Date?] = Array(repeating: nil, count: weekday)
        for d in range { days.append(cal.date(byAdding: .day, value: d - 1, to: monthStart)) }
        while days.count % 7 != 0 { days.append(nil) }
        return days
    }

    /// Die sieben Tage, die im Band gerade zu sehen sind.
    private var weekDays: [Date] {
        let first = lead.flatMap { Fmt.date(fromDayKey: $0) } ?? monday(selected)
        return (0..<7).compactMap { cal.date(byAdding: .day, value: $0, to: cal.startOfDay(for: first)) }
    }
    private func monday(_ d: Date) -> Date {
        cal.date(byAdding: .day, value: -((cal.component(.weekday, from: d) + 5) % 7), to: cal.startOfDay(for: d)) ?? d
    }
    /// Alle Tage im Band: ein halbes Jahr zurück, ein Jahr voraus.
    private static let band: [String] = {
        let c = Calendar(identifier: .gregorian), t = c.startOfDay(for: Date())
        return (-190...380).compactMap { c.date(byAdding: .day, value: $0, to: t).map { Fmt.dayKey($0) } }
    }()

    private var headline: String {
        switch mode {
        case .month: return Fmt.month(selected)
        case .week:
            let d = weekDays
            return "\(Fmt.date(d.first ?? selected).prefix(5)) – \(Fmt.date(d.last ?? selected).prefix(5))"
        case .day: return Fmt.dayLong(selected)
        case .list: return T("Meine Einsätze")
        }
    }

    /// Beispielsatz mit einem echten Namen der Firma.
    private var planSentence: String? {
        let me = (state.me?.email ?? "").lowercased()
        guard !state.sites.isEmpty else { return nil }
        let other = members.first { $0.id != me } ?? members.first
        guard let first = other?.displayName.split(separator: " ").first else { return nil }
        // Kurz genug für eine Zeile: nach dem Objekt fragt Nello.
        return T("Plane %@ morgen von 8 bis 12", String(first))
    }

    // MARK: Aufbau

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 30) {
                // Bei einer einzigen Person gibt es nichts zu filtern.
                if isLead, members.count > 1 { personFilter }
                VStack(alignment: .leading, spacing: 28) {
                    switch mode {
                    case .month, .list: monthGrid.swipeStep(step); daySection(selected)
                    case .week: header; weekStrip; weekList
                    case .day: header; weekStrip; dayPage.swipeStep(step)
                    }
                }
                .id(mode).transition(.opacity)
                // Unter dem Plan: ein Satz genügt, Nello plant ein (Stefan, 30.12.2026, 22:05 und 31.12., 00:59: „unter dem Inhalt").
                // Seit 02.01.2027 zuerst die ganze Woche: Nello schlägt vor, die Leitung gibt frei oder ändert.
                if isLead, let say = planSentence { NelloHint(say: state.sites.first.map { [T("Plane nächste Woche %@", $0.name), say] } ?? [say]) }
            }
            .animation(.soft, value: mode)
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 20)
            .padding(.bottom, 120)
        }
        .avenPullAtEnd(state.lens != .client)
        .pageBackground()
        .task(id: windowKey) { await load() }
        #if DEBUG
        .task { if Szenen.aktiv == 61 { try? await Task.sleep(for: .seconds(2)); filter = members.first?.id } }
        #endif
        .task(id: cal.component(.year, from: mode == .month ? selected : weekDays.last ?? selected)) {
            struct R: Decodable { var holidays: [String: String]? }
            let y = String(cal.component(.year, from: mode == .month ? selected : weekDays.last ?? selected))
            guard !holidays.keys.contains(where: { $0.hasPrefix(y) }) else { return }
            if let r: R = try? await state.api.get("api/region", query: ["year": y], cacheKey: "holidays-\(y)") { holidays.merge(r.holidays ?? [:]) { _, new in new } }
        }
        // Das Plus oben plant für den Tag, der hier gewählt ist.
        .onAppear { state.planDay = selected }
        .onDisappear { state.planDay = nil }
        .onChange(of: selected) { _, d in state.planDay = d }
        .onChange(of: state.planTick) { _, _ in Task { await load() } }
        .refreshable { await load(); await state.refreshSchedule() }
        .sheet(isPresented: $showNew, onDismiss: { quickPlanning = false }) {
            // Ist im Kalender eine Person gewählt, ist sie im Blatt schon gesetzt.
            CalendarNewEntrySheet(date: selected, members: members.isEmpty ? [] : members, presetWho: members.first { $0.id == filter }?.email ?? "", planned: { landed($0) }) { await load(); await state.refreshSchedule() }
                .fittedSheet()
        }
        .sheet(isPresented: $awayNew) {
            NewAbsenceSheet(day: selected) { await load() }.fittedSheet()
        }
        .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
        .sheet(item: $edit) { e in
            PlanEntryEditSheet(entry: e, members: members, done: { what in
                if case .changed(let now) = what { landed(now, replacing: e) } else { gone(e) }
            }, more: { DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { detail = .entry(e) } })
            .environmentObject(state).fittedSheet()
        }
        .sheet(item: $decide, onDismiss: { Task { await load() } }) { AusfallSheet(item: $0).environmentObject(state).schiftaSheet() }
    }

    /// Welcher Zeitraum geladen ist: der Monat um das, was zu sehen ist.
    private var anchor: Date { mode == .month ? monthStart : (cal.date(from: cal.dateComponents([.year, .month], from: weekDays.first ?? selected)) ?? monthStart) }
    private var windowKey: String { Fmt.dayKey(anchor) }

    /// Nur EINE Reihe zum Umschalten, und die steht oben auf der Seite; hier der Zeitraum und das Blättern. Gewischt wird direkt im Plan.
    /// Seit 13:32 steht er nicht mehr als zweite Überschrift unter „Plan", sondern im Kalender selbst: Monat links, blättern rechts,
    /// „Heute" nur, wenn man woanders ist.
    private var header: some View {
        PlanHead(text: headline) {
            HStack(spacing: 6) {
                if !cal.isDateInToday(selected) {
                    Button { Haptics.tap(); withAnimation(.schifta) { selected = Date(); lead = key(monday(Date())) } } label: {
                        Text(T("Heute")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).frame(height: 38).background(Palette.fill, in: Capsule()).frame(height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).transition(.opacity.combined(with: .scale(scale: 0.9)))
                }
                turn("chevron.backward", T("Zurück")) { step(-1) }
                turn("chevron.forward", T("Weiter")) { step(1) }
            }
        }
    }

    private func turn(_ symbol: String, _ label: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Image(systemName: symbol).font(.mark(14, .bold)).foregroundStyle(Palette.ink)
                .frame(width: 38, height: 38).background(Palette.fill, in: Circle()).frame(height: 44).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label)
    }

    private func step(_ n: Int) {
        let unit: Calendar.Component = mode == .month ? .month : (mode == .week ? .weekOfYear : .day)
        ahead = n > 0
        withAnimation(.schifta) {
            selected = cal.date(byAdding: unit, value: n, to: selected) ?? selected
            if mode == .week { lead = (weekDays.first.flatMap { cal.date(byAdding: .day, value: n * 7, to: $0) }).map { key($0) } }
            else if !weekDays.contains(where: { cal.isDate($0, inSameDayAs: selected) }) { lead = key(monday(selected)) }
        }
    }

    /// Gesichter mit Namen darunter statt Kapseln (Stefan, 26.12.2026, 15:29: „besser machen"): bis zu fünf Leute stehen ohne Schieben da.
    /// Ist jemand gewählt, treten die anderen zurück.
    private var personFilter: some View {
        ViewThatFits(in: .horizontal) {
            HStack(alignment: .top, spacing: 0) { filterFaces.frame(maxWidth: .infinity) }.frame(minWidth: CGFloat(members.count + 1) * 64)
            ScrollView(.horizontal, showsIndicators: false) { HStack(alignment: .top, spacing: 0) { filterFaces.frame(width: 78) } }.scrollClipDisabled()
        }
    }

    @ViewBuilder private var filterFaces: some View {
        pick(T("Alle"), on: filter == nil) { filter = nil } face: {
            Image(systemName: "person.2.fill").font(.mark(19, .semibold)).foregroundStyle(filter == nil ? Palette.ink : Palette.faint)
                .frame(width: 50, height: 50).background(Palette.surface, in: Circle())
        }
        ForEach(members) { m in
            let on = filter == m.id
            pick(m.displayName.components(separatedBy: " ").first ?? m.displayName, on: on) { filter = on ? nil : m.id } face: {
                Avatar(name: m.displayName, size: 50, email: m.email, opens: false)
                    .opacity(filter == nil || on ? 1 : 0.42)
            }
        }
    }

    private func pick<V: View>(_ name: String, on: Bool, _ go: @escaping () -> Void, @ViewBuilder face: () -> V) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            // Ohne Fläche um den Namen: gewählt ist, was dunkel und voll zu sehen ist (Stefan, 26.12.2026, 22:57: „einfacher alles").
            VStack(spacing: 9) {
                face()
                Text(name).font(.pt(14, on ? .bold : .medium)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.85).padding(.horizontal, 4)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(name).accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Monat

    private var monthGrid: some View {
        VStack(spacing: 12) {
            header.padding(.bottom, 6)
            HStack(spacing: 0) {
                ForEach(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], id: \.self) { d in
                    Text(d).font(.pt(14, .medium)).foregroundStyle(Palette.faint).frame(maxWidth: .infinity)
                }
            }
            let days = monthDays
            VStack(spacing: 5) {
            ForEach(0..<(days.count / 7), id: \.self) { row in
                let week = days[(row * 7)..<(row * 7 + 7)].compactMap { $0 }
                let shape = weekShape(week)
                HStack(spacing: 4) {
                    ForEach(0..<7, id: \.self) { col in
                        if let d = days[row * 7 + col] { dayCell(d, shape) } else { Color.clear.frame(minWidth: 0, maxWidth: .infinity, minHeight: shape.height) }
                    }
                }
            }
            }
            .id(monthStart)
            .transition(.asymmetric(insertion: .offset(x: ahead ? 60 : -60).combined(with: .opacity), removal: .opacity))
            if filter == nil { legend.padding(.top, 14).padding(.bottom, 2).transition(.opacity) } else { personLine.padding(.top, 10).transition(.opacity) }
        }
        .padding(.horizontal, 14).padding(.vertical, 18)
        .cardGround(32).environment(\.onCard, true)
    }

    private static let doneInk = Color(light: 0xA9AFB8, dark: 0x7E838B)

    private func doneOn(_ k: String) -> Bool {
        if isLead { return members.contains { m in (filter == nil || m.id == filter) && (m.shifts ?? []).contains { ($0.date ?? "") == k && $0.status == "done" } } }
        return state.shifts.contains { $0.isDone && ($0.startDate.map { Fmt.dayKey($0) } ?? "") == k }
    }

    /// Jede Woche ist so hoch, wie sie es braucht: eine leere niedrig, eine mit Kollegen hoch. Sonst klafft der Monat (Bild vom 31.12.2026, 12:41).
    private enum WeekShape {
        case empty, times, faces, both
        var height: CGFloat { switch self { case .empty: return 46; case .times: return 58; case .faces: return 60; case .both: return 80 } }
        var showsFaces: Bool { self == .faces || self == .both }
        var showsTimes: Bool { self == .times || self == .both }
    }
    private func weekShape(_ week: [Date]) -> WeekShape {
        // Leitung mit allen: Gesichter in jeder Woche, damit das Raster ruhig bleibt.
        if isLead, filter == nil { return .faces }
        let keys = week.map { key($0) }, list = keys.flatMap { items(on: $0) }
        if list.contains(where: { !mates(of: $0).isEmpty }) { return .both }
        return list.isEmpty && !keys.contains(where: { doneOn($0) }) ? .empty : .times
    }

    private func dayCell(_ d: Date, _ shape: WeekShape) -> some View {
        let k = key(d)
        let isSel = cal.isDate(d, inSameDayAs: selected)
        let isToday = cal.isDateInToday(d)
        let done = doneOn(k), away = !absences(on: k).isEmpty, feast = holidays[k] != nil
        // Genau EIN Zeichen je Tag. Seit 26.12.2026, 15:29 („man sieht fast nie, wenn jemand dran ist") sind es Gesichter statt farbiger Linien, und
        // für eine gewählte Person füllt sich der Tag mit der Uhrzeit. Abwesend färbt den Tag zart rot, ein Feiertag die Zahl.
        let list = items(on: k), solo = !isLead || filter != nil, one = solo ? list.first : nil
        let past = k < key(Date())
        // Leitung: alle, die an dem Tag dran sind. Kraft oder eine gewählte Person: wer mit ihr zusammen putzt.
        var people: [CalMember] = []
        for item in list {
            let here: [CalMember] = solo ? mates(of: item) : (item.member.map { [$0] } ?? [])
            for m in here where !people.contains(where: { $0.id == m.id }) { people.append(m) }
        }
        let busy = !list.isEmpty || done
        return VStack(spacing: 2) {
            Text("\(cal.component(.day, from: d))")
                .font(.pt(17, isSel || isToday ? .bold : .semibold)).tracking(-0.3)
                .foregroundStyle(isSel ? Palette.startGlyph : feast ? Spark.orange : isToday ? Palette.link : missed(k) ? TagTone.red.ink : past && !busy ? Palette.faint : Palette.ink)
            if shape.showsFaces, !(solo && people.isEmpty) {
                Group { if people.isEmpty, done, !solo { Image(systemName: "checkmark").font(.fixed(12, .heavy)).foregroundStyle(isSel ? Palette.startGlyph : Self.doneInk) } else { faces(people, selected: isSel) } }.frame(height: 22)
            }
            if shape.showsTimes { timeMark(one, done: done, selected: isSel).frame(height: 18) }
        }
        // Die Zahlen einer Woche stehen auf einer Linie, auch wenn nur ein Tag Kollegen hat.
        .padding(.top, shape == .both ? 8 : 0)
        .frame(minWidth: 0, maxWidth: .infinity, minHeight: shape.height, alignment: shape == .both ? .top : .center)
        // Ein Tag mit Arbeit liegt auf einer leisen Fläche, freie Tage stehen frei: so sieht man den Monat auf einen Blick. Voll blau ist nur
        // der gewählte Tag, rot heißt gefehlt, gelb abwesend.
        .background {
            let shape = RoundedRectangle(cornerRadius: 16, style: .continuous)
            if isSel { shape.fill(Palette.calm.gradient) } else if missed(k) { shape.fill(TagTone.red.fill) } else if away { shape.fill(TagTone.yellow.fill) } else if !list.isEmpty { shape.fill(past ? Palette.fill : Palette.picked) } else if isToday { shape.fill(Palette.fill) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(spoken(d, k, list, one, people, done: done, away: away))
        .accessibilityAddTraits(isSel ? [.isButton, .isSelected] : .isButton)
        .contentShape(Rectangle())
        .onTapGesture {
            withAnimation(.schifta) { selected = d }
            // Leitung, leerer Tag ab heute: gleich „Einsatz planen" für diesen Tag (Stefan, 02.01.2027: „Tipp auf leeres Datum plant direkt").
            if isLead, !past, list.isEmpty, !away, !feast { Haptics.tap(); showNew = true }
        }
        .onLongPressGesture(minimumDuration: 0.4) {
            selected = d
            quickPlanning = true
            showNew = true
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: quickPlanning)
    }

    /// Der Tag in Worten, für VoiceOver.
    private func spoken(_ d: Date, _ k: String, _ list: [CalItem], _ one: CalItem?, _ people: [CalMember], done: Bool, away: Bool) -> String {
        var words = [Fmt.dayLong(d)]
        if let h = holidays[k] { words.append(h) }
        if list.isEmpty { if done { words.append(T("Erledigt")) } } else {
            let n = cards(on: k).count
            words.append(n == 1 ? T("1 Einsatz") : T("%d Einsätze", n))
        }
        if let one { words.append(one.entry.timeRange) }
        words += people.map(\.displayName)
        if away { words.append(T("Abwesend")) }
        return words.joined(separator: ", ")
    }

    /// Höchstens zwei runde Zeichen, damit nichts über die Spalte läuft: zwei Gesichter, oder eines und wie viele noch.
    @ViewBuilder private func faces(_ people: [CalMember], selected: Bool) -> some View {
        if people.isEmpty { Color.clear } else {
            HStack(spacing: -6) {
                ForEach(Array(people.prefix(people.count > 2 ? 1 : 2).enumerated()), id: \.element.id) { i, m in Avatar(name: m.displayName, size: 22, email: m.email, live: false).zIndex(Double(3 - i)) }
                if people.count > 2 {
                    Text(verbatim: "+\(people.count - 1)").font(.fixed(11, .bold)).tracking(-0.4).foregroundStyle(selected ? Palette.startGlyph : Palette.ink)
                        .frame(width: 21, height: 21).background(selected ? Color.white.opacity(0.26) : Palette.surface, in: Circle())
                }
            }
        }
    }

    /// Die Zeit, so kurz wie möglich, damit sie mit Luft in die Spalte passt: „8–11", sonst der Beginn „8:30"; bei mehreren Einsätzen
    /// zählt der erste. War sie schon da, steht der Haken.
    @ViewBuilder private func timeMark(_ one: CalItem?, done: Bool, selected: Bool) -> some View {
        if done {
            Image(systemName: "checkmark").font(.fixed(12, .heavy)).foregroundStyle(selected ? Palette.startGlyph : Self.doneInk)
        } else if let e = one?.entry, let t = Self.short(e.startTime, e.endTime) {
            Text(t).font(.pt(14, .medium)).tracking(-0.5).monospacedDigit().lineLimit(1).minimumScaleFactor(0.75).foregroundStyle(selected ? Palette.startGlyph : Palette.soft).padding(.horizontal, 3)
        } else if one != nil {
            Capsule().fill(selected ? Palette.startGlyph : Palette.link).frame(width: 16, height: 4)
        } else { Color.clear }
    }

    static func short(_ from: String?, _ to: String?) -> String? {
        guard let a = ShiftCard.minutes(from) else { return nil }
        func word(_ m: Int) -> String { m % 60 == 0 ? "\(m / 60)" : "\(m / 60):" + String(format: "%02d", m % 60) }
        guard let b = ShiftCard.minutes(to), a % 60 == 0, b % 60 == 0 else { return word(a) }
        return word(a) + "–" + word(b)
    }

    /// Für eine gewählte Person: wie oft sie in diesem Monat dran ist und wann das nächste Mal. Ein Tipp springt zu diesem Tag.
    private var personLine: some View {
        let prefix = String(key(monthStart).prefix(7)), today = key(Date())
        let mine = items.filter { ($0.entry.date ?? "").hasPrefix(prefix) }
        let next = items.filter { ($0.entry.date ?? "") >= today }.min { (($0.entry.date ?? "") + ($0.entry.startTime ?? "")) < (($1.entry.date ?? "") + ($1.entry.startTime ?? "")) }
        let day = next.flatMap { Fmt.date(fromDayKey: $0.entry.date) }
        return Button { if let day { Haptics.tap(); withAnimation(.schifta) { selected = day } } } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(mine.isEmpty ? T("Diesen Monat nicht eingeplant") : mine.count == 1 ? T("1 Einsatz in diesem Monat") : T("%d Einsätze in diesem Monat", mine.count)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                    if let next, let day {
                        Text(T("Nächster: %@", [Fmt.dayShort(day), next.entry.startTime ?? "", next.entry.label ?? next.entry.title ?? ""].filter { !$0.isEmpty }.joined(separator: ", "))).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    }
                }
                .lineLimit(1).minimumScaleFactor(0.85)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 16).padding(.vertical, 11).frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .background(Palette.fill, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var awayMark: some View { RoundedRectangle(cornerRadius: 6, style: .continuous).fill(TagTone.yellow.fill).frame(width: 18, height: 18) }
    /// Rot heißt im ganzen Plan nur eines: ohne Absage nicht gekommen.
    private var missMark: some View { RoundedRectangle(cornerRadius: 6, style: .continuous).fill(TagTone.red.ground.opacity(0.5)).frame(width: 18, height: 18) }
    private func missed(_ k: String) -> Bool { missing.items.contains { $0.date == k && $0.missing && (filter == nil || $0.email == filter) } }

    /// Legende mit genau den Zeichen aus dem Raster. Wer welche Farbe hat, zeigen die Ringe oben
    /// in der Personen-Auswahl, darum hier keine zweite Namensreihe (Stefan, 15.12.2026).
    private var legend: some View {
        HStack(spacing: 0) {
            legendItem(T("Einsatz")) {
                HStack(spacing: 2) {
                    if isLead, members.count > 1 { HStack(spacing: -7) { ForEach(members.prefix(2)) { m in Avatar(name: m.displayName, size: 20, email: m.email, live: false) } } }
                    else { RoundedRectangle(cornerRadius: 6, style: .continuous).fill(Palette.picked).frame(width: 18, height: 18) }
                }
            }
            Spacer(minLength: 6)
            legendItem(T("Erledigt")) { Image(systemName: "checkmark").font(.mark(11, .black)).foregroundStyle(Self.doneInk) }
            Spacer(minLength: 6)
            legendItem(T("Abwesend")) { awayMark }
            // Nur wenn im gezeigten Monat wirklich jemand gefehlt hat.
            if monthDays.contains(where: { $0.map { missed(key($0)) } ?? false }) {
                Spacer(minLength: 6)
                legendItem(T("Gefehlt")) { missMark }
            }
        }
        .padding(.horizontal, 12).frame(minHeight: 34)
    }

    private func legendItem<S: View>(_ t: String, @ViewBuilder _ sign: () -> S) -> some View {
        HStack(spacing: 7) {
            sign()
            Text(t).font(.pt(14, .semibold)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Woche

    /// Ein Band aus Tagen, das man mit dem Finger frei schiebt; es rastet auf einem Tag ein. Unter der Zahl steht nur dann etwas,
    /// wenn etwas ist: das Zeichen des Feiertags oder die Zahl der Einsätze. Die Punkte für „nichts" sind weg (Stefan, 26.12.2026, 11:07).
    private var weekStrip: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            LazyHStack(spacing: 6) {
                ForEach(Self.band, id: \.self) { k in
                    dayPill(k).containerRelativeFrame(.horizontal, count: 7, span: 1, spacing: 6)
                }
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.viewAligned)
        .scrollPosition(id: $lead, anchor: .leading)
        .scrollClipDisabled()
        .frame(height: 84)
        .onAppear { if lead == nil { lead = key(monday(selected)) } }
        .sensoryFeedback(.selection, trigger: lead)
    }

    private func dayPill(_ k: String) -> some View {
        let d = Fmt.date(fromDayKey: k) ?? Date()
        let isSel = cal.isDate(d, inSameDayAs: selected), today = cal.isDateInToday(d), n = cards(on: k).count
        // Der gewählte Tag bleibt die volle blaue Fläche: darauf steht alles weiß (Stefan, 30.12.2026, 20:27).
        let ink = isSel ? Palette.startGlyph : today ? Palette.calm : Palette.ink
        return Button { Haptics.select(); withAnimation(.schifta) { selected = d } } label: {
            VStack(spacing: 3) {
                Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .medium)).foregroundStyle(isSel ? Palette.startGlyph.opacity(0.85) : Palette.soft)
                Text("\(cal.component(.day, from: d))").font(.pt(18, .semibold)).foregroundStyle(ink)
                Group {
                    if let h = holidays[k] {
                        Image(systemName: HolidaySign.symbol(h)).font(.mark(13, .semibold)).foregroundStyle(isSel ? Palette.startGlyph : Palette.link)
                    } else if n > 0 {
                        Text("\(n)").font(.fixed(12, .semibold)).foregroundStyle(isSel ? Palette.calm : Palette.startGlyph)
                            .frame(minWidth: 20, minHeight: 20).background(isSel ? Palette.startGlyph : Palette.calm, in: Circle())
                    } else { Color.clear }
                }
                .frame(height: 20)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(isSel ? Palette.calm : today ? Palette.calm.opacity(0.14) : Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(Fmt.dayLong(d) + (holidays[k].map { ", " + $0 } ?? "") + (n > 0 ? ", " + (n == 1 ? T("1 Einsatz") : T("%d Einsätze", n)) : ""))
    }

    /// Die sichtbaren Tage untereinander: links der Tag als Feld, rechts, was an ihm ist. Leere Tage fallen weg.
    @ViewBuilder private var weekList: some View {
        let full = weekDays.filter { d in let k = key(d); return !items(on: k).isEmpty || !absences(on: k).isEmpty || holidays[k] != nil }
        if full.isEmpty {
            nothing(T("In diesen Tagen ist nichts geplant."))
        } else {
            VStack(alignment: .leading, spacing: 14) { ForEach(full, id: \.self) { dayRow($0) } }
        }
    }

    private func nothing(_ t: String) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 14) {
                Image("i3d-kalender").resizable().scaledToFit().frame(width: 44, height: 44)
                Text(t).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            if isLead {
                Button { Haptics.tap(); showNew = true } label: {
                    Text(T("Einsatz planen")).font(.pt(17, .semibold)).foregroundStyle(Palette.keyGlyph).frame(maxWidth: .infinity, minHeight: 48).background(Palette.key, in: Capsule())
                }
                .buttonStyle(PressStyle())
            }
        }
        .padding(18).cardGround(28)
    }

    private func dayRow(_ d: Date) -> some View {
        let today = cal.isDateInToday(d)
        return HStack(alignment: .top, spacing: 10) {
            VStack(spacing: -1) {
                Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .medium)).opacity(0.85)
                Text("\(cal.component(.day, from: d))").font(.pt(20, .heavy)).tracking(-0.4)
            }
            .foregroundStyle(today ? Palette.pickedInk : Palette.ink)
            .frame(width: 48, height: 56)
            .background(today ? Palette.picked : Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
            .accessibilityElement(children: .ignore).accessibilityLabel(Fmt.dayLong(d))
            VStack(alignment: .leading, spacing: 8) { dayThings(key(d)) }.frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    // MARK: Tag

    /// Feiertag, Abwesende und Einsätze eines Tages.
    @ViewBuilder private func dayThings(_ k: String, plan: Bool = false) -> some View {
        if let h = holidays[k] {
            HStack(spacing: 12) {
                HolidaySign(name: h)
                VStack(alignment: .leading, spacing: 1) {
                    Text(h).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                    Text(plan ? T("Feiertag, nichts geplant") : T("Feiertag")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
                if plan { planKey }
            }
            .padding(10)
            .cardGround(24)
        }
        ForEach(absences(on: k)) { a in
            HStack(spacing: 12) {
                Image(systemName: a.kind == "krank" ? "cross.case.fill" : "airplane").font(.mark(16, .semibold)).foregroundStyle(Palette.link)
                    .frame(width: 40, height: 40)
                VStack(alignment: .leading, spacing: 1) {
                    Text(AbsencesView.who(a, me: state.me?.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(T("Abwesend")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
                StateTag(text: a.status == "offen" || a.status == "beantragt" ? T("Ausstehend") : T("Genehmigt"), tone: .yellow)
            }
            .padding(8).padding(.trailing, 8)
            // Abwesend ist mit Ansage, also gelb.
            .background(TagTone.yellow.wash, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
        }
        ForEach(cards(on: k)) { g in
            if g.items.count > 1 { together(g.items) } else { row(g.items[0]) }
        }
    }

    /// Ein ganzer Tag: oben in einer Zeile, wie viele Einsätze und Stunden es sind, darunter alles der Reihe nach.
    private var dayPage: some View {
        let k = key(selected), list = items(on: k)
        let shown = cards(on: k).count
        let people = Set(list.compactMap { $0.member?.id }).count
        let minutes = list.reduce(0) { sum, i in
            guard let a = ShiftCard.minutes(i.entry.startTime), let b = ShiftCard.minutes(i.entry.endTime) else { return sum }
            return sum + (b > a ? b - a : b - a + 1440)
        }
        return VStack(alignment: .leading, spacing: 10) {
            if !list.isEmpty {
                HStack(spacing: 6) {
                    Text(shown == 1 ? T("1 Einsatz") : T("%d Einsätze", shown)).foregroundStyle(Palette.ink)
                    if shown < list.count, people > 1 { Text("· " + T("%d Personen", people)).foregroundStyle(Palette.soft) }
                    if minutes > 0 { Text("· " + ShiftCard.span(minutes)).foregroundStyle(Palette.soft) }
                }
                .font(.pt(17, .semibold)).padding(.horizontal, 4)
            }
            dayThings(k)
            if list.isEmpty, absences(on: k).isEmpty { nothing(T("An diesem Tag ist nichts geplant.")) }
        }
        .id(k).transition(.asymmetric(insertion: .offset(x: ahead ? 40 : -40).combined(with: .opacity), removal: .opacity))
    }

    /// Der gewählte Tag unter dem Monat: Datum klein darüber, darunter alles in Karten wie sonst auch. Ist nichts geplant, sagt es
    /// eine ruhige Zeile, und die Leitung kann von hier aus gleich planen (Stefan, 26.12.2026, 12:11).
    private func daySection(_ d: Date) -> some View {
        let k = key(d), free = items(on: k).isEmpty && absences(on: k).isEmpty
        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 6) {
                Text(cal.isDateInToday(d) ? T("Heute") + ", " + Fmt.dayShort(d) : Fmt.dayLong(d)).sectionHead().contentTransition(.opacity)
                if !items(on: k).isEmpty { CountPill(cards(on: k).count) }
                Spacer(minLength: 0)
                dayAdd
            }
            // An einem freien Feiertag genügt eine Karte: was für ein Tag es ist, und daneben die Taste zum Planen (Stefan, 26.12.2026, 12:37).
            dayThings(k, plan: free && isLead)
            if free, holidays[k] == nil {
                HStack(spacing: 14) {
                    SunkIcon(name: "kalender", size: 40)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(T("Nichts geplant")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                        Text(cal.isDateInToday(d) ? T("Heute ist alles frei.") : T("An diesem Tag ist alles frei.")).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    Spacer(minLength: 0)
                    if isLead { planKey }
                }
                .padding(.leading, 14).padding(.trailing, 10).frame(minHeight: 68).cardGround(24)
            }
        }
        .id(k).transition(.opacity)
    }

    /// Am gewählten Tag gleich etwas anlegen (Stefan, 29.12.2026, 22:18): die Leitung einen Einsatz, jede Person eine Abwesenheit.
    private var dayAdd: some View {
        Menu {
            if isLead { Button { showNew = true } label: { Label(T("Einsatz planen"), systemImage: "calendar.badge.plus") } }
            Button { awayNew = true } label: { Label(T("Abwesenheit eintragen"), systemImage: "airplane") }
        } label: {
            Image(systemName: "plus").font(.mark(14, .bold)).foregroundStyle(Palette.ink)
                .frame(width: 34, height: 34).background(Palette.fill, in: Circle()).frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .accessibilityLabel(T("Anlegen"))
    }

    private var planKey: some View {
        Button { Haptics.tap(); showNew = true } label: {
            HStack(spacing: 6) {
                Image(systemName: "plus").font(.mark(13, .bold))
                Text(T("Planen")).font(.pt(15, .semibold))
            }
            .foregroundStyle(Palette.smallKeyGlyph).padding(.horizontal, 14).frame(height: 38).background(Palette.smallKey, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    /// Wer zur selben Zeit im selben Objekt eingeteilt ist: gleicher Tag, gleiches Objekt, die Zeiten überschneiden sich
    /// (Stefan, 30.12.2026, 21:04: „wenn zwei an einer Schicht arbeiten, dezent kennzeichnen").
    private func mates(of item: CalItem) -> [CalMember] {
        guard let day = item.entry.date else { return [] }
        guard let me = item.member else { return crews[item.entry.id] ?? [] }
        let place = (item.entry.label ?? item.entry.title ?? "").lowercased()
        guard !place.isEmpty, let a = item.entry.startTime, let b = item.entry.endTime else { return [] }
        return items(on: day).compactMap { other in
            guard let m = other.member, m.id != me.id, (other.entry.label ?? other.entry.title ?? "").lowercased() == place,
                  let c = other.entry.startTime, let d = other.entry.endTime, a < d, c < b else { return nil }
            return m
        }
    }

    /// „Volker", „Ich und Volker" oder „Ich, Volker +2".
    private func with(_ team: [CalMember]) -> String {
        let all = team.map(\.displayName)
        let names = team.prefix(2).map { Who.short($0.displayName, $0.email, among: all) }
        return team.count > 2 ? names.joined(separator: ", ") + " +\(team.count - 2)" : names.joined(separator: " " + T("und") + " ")
    }

    /// Eine Karte für alle mit derselben Schicht. Jeder Name öffnet den Einsatz dieser Person, ein Tipp daneben den eigenen
    /// oder den ersten.
    private func together(_ group: [CalItem]) -> some View {
        let me = (state.me?.email ?? "").lowercased()
        let mine = group.first { $0.member?.id == me } ?? group[0]
        let people = [mine] + group.filter { $0.id != mine.id }
        var face = mine.entry
        if work(face).isEmpty, let t = group.map({ work($0.entry) }).first(where: { !$0.isEmpty }) { face.title = t }
        if (face.note ?? "").isEmpty { face.note = group.compactMap(\.entry.note).first { !$0.isEmpty } }
        return PlanFace(entry: face, mark: missing.item(mine.entry, mine.member?.email)) {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(people) { one in
                        if let m = one.member {
                            Button { open(one.entry) } label: {
                                HStack(spacing: 7) {
                                    Avatar(name: m.displayName, size: 24, email: m.email)
                                    Text(Who.shown(m.displayName, m.email)).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                                }
                                .padding(.leading, 4).padding(.trailing, 11).frame(height: 32).background(Palette.fill, in: Capsule())
                            }
                            .buttonStyle(PressStyle())
                        }
                    }
                }
            }
        }
        .contentShape(Rectangle())
        .onTapGesture { Haptics.tap(); detail = .entry(mine.entry) }
    }

    private func row(_ item: CalItem) -> some View {
        let team = mates(of: item)
        let mark = missing.item(item.entry, item.member?.email)
        return Button { if let mark, isLead, mark.email != (state.me?.email ?? "").lowercased() { Haptics.tap(); decide = mark } else { open(item.entry) } } label: {
            // Dieselbe Karte wie in der Liste (Stefan, 26.12.2026, 08:39); hier kommen Person, Firma und offene Anfrage dazu.
            PlanFace(entry: item.entry, mark: mark) {
                if item.member != nil || !team.isEmpty || item.entry.employerName != nil || item.entry.request?.status == "offen" {
                    HStack(spacing: 8) {
                        if let m = item.member ?? (team.isEmpty ? nil : CalMember(name: state.me?.name, email: state.me?.email ?? "")) {
                            // Zu zweit oder mehr: die Gesichter dicht beieinander, ich zuerst, dahinter „Ich und Volker"
                            // (Stefan, 31.12.2026, 11:16: nie „mit", immer „und").
                            let mail = (state.me?.email ?? "").lowercased(), crew = ([m] + team).filter { $0.id == mail } + ([m] + team).filter { $0.id != mail }
                            HStack(spacing: -7) { ForEach(crew.prefix(3)) { p in Avatar(name: p.displayName, size: 24, email: p.email) } }
                            Text(with(crew)).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        if let c = item.entry.employerName { Text(c).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
                        Spacer(minLength: 0)
                        if item.entry.request?.status == "offen", mark == nil {
                            Text(item.entry.request?.kind == "absage" ? T("Absage angefragt") : T("Verschieben angefragt")).font(.pt(14, .semibold)).foregroundStyle(Palette.send).lineLimit(1)
                        }
                    }
                }
            }
        }
        .buttonStyle(PressStyle())
        .overlay(alignment: .bottomTrailing) { if isFresh(item.entry, item.member?.email) { FreshPlanMark().padding(10) } }
    }

    // MARK: Ändern und sofort zeigen

    /// Die Leitung öffnet den Einsatz einer anderen Person zum Ändern, solange er nicht vorbei ist. Eigene Einsätze und alles Vergangene
    /// zeigen wie bisher das volle Blatt.
    private func open(_ e: ScheduleEntry) {
        Haptics.tap()
        let mine = (e.userEmail ?? "").lowercased() == (state.me?.email ?? "").lowercased()
        if isLead, !mine, e.userEmail != nil, (e.date ?? "") >= key(Date()) { edit = e } else { detail = .entry(e) }
    }

    private func isFresh(_ e: ScheduleEntry, _ email: String?) -> Bool {
        guard let fresh else { return false }
        return fresh == (email ?? e.userEmail ?? "").lowercased() + "|" + (e.date ?? "") + "|" + (e.startTime ?? "")
    }

    /// Eben eingeplant oder geändert: der Einsatz steht sofort am Tag, mit Gesicht im Monat und kurzem Schild an der Zeile. Der Server
    /// lädt danach still nach und ersetzt die vorläufige Zeile durch die echte.
    private func landed(_ p: PlannedEntry, replacing old: ScheduleEntry? = nil) {
        var next = members
        if let old, let from = next.firstIndex(where: { ($0.entries ?? []).contains { $0.id == old.id } }) { next[from].entries?.removeAll { $0.id == old.id } }
        if let to = next.firstIndex(where: { $0.email.lowercased() == p.email.lowercased() }) {
            var e = old ?? ScheduleEntry(id: "neu-" + UUID().uuidString, title: p.title, label: p.label.isEmpty ? nil : p.label)
            e.date = p.date; e.startTime = p.startTime; e.endTime = p.endTime; e.userEmail = next[to].email
            next[to].entries = (next[to].entries ?? []) + [e]
        }
        withAnimation(.spring(response: 0.45, dampingFraction: 0.82)) {
            members = next
            if let d = Fmt.date(fromDayKey: p.date) { selected = d }
            fresh = p.mark
        }
        Haptics.notify(.success)
        let mark = p.mark
        Task {
            try? await Task.sleep(for: .seconds(2.8))
            if fresh == mark { withAnimation(.easeOut(duration: 0.35)) { fresh = nil } }
        }
        // Heute und die anderen Seiten laden von selbst nach.
        state.planTick += 1
        Task { await state.refreshSchedule() }
    }

    /// Abgesagt: die Zeile verschwindet sofort.
    private func gone(_ e: ScheduleEntry) {
        var next = members
        for i in next.indices { next[i].entries?.removeAll { $0.id == e.id } }
        withAnimation(.schifta) { members = next }
    }

    // MARK: Laden

    private func load() async {
        let start = cal.date(byAdding: .day, value: -7, to: anchor) ?? anchor
        let end = cal.date(byAdding: .day, value: 40, to: anchor) ?? anchor
        if isLead {
            if let res: CalResponse = try? await state.api.get("api/admin/calendar", query: ["from": Fmt.dayKey(start), "to": Fmt.dayKey(end)]) {
                members = res.members ?? []
            }
        } else if state.lens == .worker {
            await loadCrews()
        }
        if let res: AbsencesList = try? await state.api.get("api/absences") { absences = res.absences ?? [] }
        await missing.load(state)
    }

    private func loadCrews() async {
        struct One: Decodable { var id: String; var crew: LossyList<ShiftInfo.Crew>? }
        struct Answer: Decodable { var entries: LossyList<One>? }
        var out: [String: [CalMember]] = [:]
        // Erst, was das Gerät von den nächsten Einsätzen schon weiß: so steht das Bild sofort da und auch, wenn der Server den Weg noch nicht kennt.
        for e in state.schedule {
            if let i = ShiftInfoModel.known(e), let c = i.crew, !c.isEmpty { out[e.id] = c.map { CalMember(name: $0.name, email: $0.email) } }
        }
        if !out.isEmpty { withAnimation(.schifta) { crews = out } }
        guard let r: Answer = try? await state.api.get("api/schedule", query: ["crew": "1"]) else { return }
        for one in r.entries?.items ?? [] { if let c = one.crew?.items, !c.isEmpty { out[one.id] = c.map { CalMember(name: $0.name, email: $0.email) } } }
        withAnimation(.schifta) { crews = out }
    }
}

// MARK: - Kopf des Plans

/// Der Zeitraum, rechts was die Seite braucht. Die Ansichten stehen als Reihe ganz oben (`PlanView.tabs`).
struct PlanHead<Side: View>: View {
    let text: String
    @ViewBuilder let side: Side
    private var words: (String, String) {
        guard let cut = text.lastIndex(of: " "), text[text.index(after: cut)...].count == 4, Int(text[text.index(after: cut)...]) != nil else { return (text, "") }
        return (String(text[..<cut]), String(text[cut...]))
    }
    var body: some View {
        HStack(spacing: 8) {
            // „Februar" dunkel, „2027" leise dahinter.
            Text("\(Text(words.0).foregroundStyle(Palette.ink))\(Text(words.1).foregroundStyle(Palette.faint))").font(.pt(19, .semibold)).tracking(-0.3)
                .lineLimit(1).minimumScaleFactor(0.65).contentTransition(.opacity).frame(minHeight: 44).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 4)
            side.layoutPriority(1)
        }
    }
}

// MARK: - Feiertage

/// Jeder Feiertag mit eigenem Zeichen von Apple in einer Kachel wie ein App-Symbol (Stefan, 26.12.2026, 11:07).
struct HolidaySign: View {
    let name: String
    var size: CGFloat = 40
    static func symbol(_ n: String) -> String {
        let t = n.lowercased()
        let list: [(String, String)] = [
            ("weihnacht", "gift.fill"), ("neujahr", "party.popper.fill"), ("drei könige", "crown.fill"), ("karfreitag", "leaf.fill"), ("oster", "hare.fill"),
            ("arbeit", "hammer.fill"), ("himmelfahrt", "cloud.sun.fill"), ("pfingst", "bird.fill"), ("fronleichnam", "sun.max.fill"), ("einheit", "flag.fill"),
            ("allerheiligen", "flame.fill"), ("reformation", "book.closed.fill"), ("frauentag", "heart.fill"), ("kindertag", "balloon.2.fill"),
            ("buß", "hands.sparkles.fill"), ("friedensfest", "bird.fill"),
        ]
        return list.first { t.contains($0.0) }?.1 ?? "star.fill"
    }
    var body: some View {
        Image(systemName: Self.symbol(name)).font(.mark(size * 0.46, .semibold)).foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(LinearGradient(colors: [Color(hex: 0x8CC3FB), Color(hex: 0x1F7AF0)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous))
            .accessibilityHidden(true)
    }
}

// MARK: - Einsatz planen

struct CalendarNewEntrySheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let date: Date
    let members: [CalMember]
    /// Sofort nach dem Speichern: was eingeplant ist, damit die Seite dahinter es ohne Neuladen zeigt.
    var planned: ((PlannedEntry) -> Void)? = nil
    let onDone: () async -> Void

    @State private var day: Date
    @State private var who = ""
    @State private var inviting = false
    @State private var site = ""
    @State private var what = ""
    @State private var note = ""
    @State private var start = Calendar.current.date(bySettingHour: 8, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var end = Calendar.current.date(bySettingHour: 16, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var busy = false
    @State private var error: String?
    /// Was der Server zum neuen Einsatz anmerkt: Urlaub, Krankheit oder nicht verfügbar. Eingeplant ist er trotzdem.
    @State private var hints: [String]
    private struct Assigned: Decodable { var warnings: [String]? }

    init(date: Date, members: [CalMember], presetSite: String = "", presetWho: String = "", hints: [String] = [], planned: ((PlannedEntry) -> Void)? = nil, onDone: @escaping () async -> Void) {
        self.date = date; self.members = members; self.onDone = onDone; self.planned = planned
        _hints = State(initialValue: hints)
        _day = State(initialValue: date)
        _site = State(initialValue: presetSite)
        _who = State(initialValue: presetWho)
    }

    private var isLead: Bool { state.lens == .admin }
    private var timeFormat: DateFormatter { let f = DateFormatter(); f.dateFormat = "HH:mm"; return f }
    // Ein Einsatz gehört immer zu einem Objekt (Stefan, 30.12.2026, 05:05: „welches Projekt?"). Gibt es Objekte, bleibt die
    // Taste antippbar und sagt, was fehlt, statt grau zu bleiben.
    private var needsSite: Bool { !state.sites.isEmpty && site.isEmpty }
    private var canSave: Bool { (!isLead || !who.isEmpty) && (!state.sites.isEmpty || !what.trimmingCharacters(in: .whitespaces).isEmpty) }

    private let presets: [(String, String, String)] = [("Früh", "06:00", "14:00"), ("Tag", "08:00", "16:00"), ("Spät", "14:00", "22:00")]

    private func apply(_ s: String, _ e: String) {
        let f = timeFormat
        if let a = f.date(from: s), let b = f.date(from: e) {
            let c = Calendar.current
            start = c.date(bySettingHour: c.component(.hour, from: a), minute: c.component(.minute, from: a), second: 0, of: day) ?? a
            end = c.date(bySettingHour: c.component(.hour, from: b), minute: c.component(.minute, from: b), second: 0, of: day) ?? b
        }
    }

    @State private var open = ""
    @State private var hearing = false

    private var dayStrip: [Date] {
        let c = Calendar.current, today = c.startOfDay(for: Date()), picked = c.startOfDay(for: day)
        let first = min(today, picked), far = c.dateComponents([.day], from: first, to: picked).day ?? 0
        return (0..<max(21, far + 15)).compactMap { c.date(byAdding: .day, value: $0, to: first) }
    }
    private func isPreset(_ p: (String, String, String)) -> Bool {
        timeFormat.string(from: start) == p.1 && timeFormat.string(from: end) == p.2
    }
    private var missingWhat: Bool { site.isEmpty && what.trimmingCharacters(in: .whitespaces).isEmpty }

    var body: some View {
        FormSheet(title: isLead ? "" : T("Einsatz planen"), button: T("Einplanen"), ready: canSave, busy: busy, error: error, quiet: hearing, go: save) {
            // Sagen statt tippen (Stefan, 30.12.2026, 14:19): „Kerstin morgen von 6 bis 10 in der Praxis" füllt alles darunter.
            // Was im Blatt schon gewählt ist, fragt Nello nicht noch einmal. Von Hand geht es weiter wie bisher.
            if isLead {
                NelloFill(topic: "einsatz", ask: T("Wer kommt wann?"), hint: T("Kerstin morgen von 6 bis 10 in der Praxis"), live: $hearing, known: {
                    var k: [String: Any] = [:]
                    if let m = members.first(where: { $0.email == who }) { k["who"] = m.name ?? m.email }
                    if !site.isEmpty { k["siteName"] = site }
                    return k
                }) { f in
                    if let n = f.words("who"), let m = members.first(where: { ($0.name ?? "") == n }) { who = m.email }
                    if let d = f.words("date").flatMap({ Fmt.date(fromDayKey: $0) }) { day = d }
                    let s = f.words("startTime") ?? timeFormat.string(from: start), e = f.words("endTime") ?? timeFormat.string(from: end)
                    apply(s, e)
                    if let n = f.words("siteName"), state.sites.contains(where: { $0.name == n }) { site = n }
                }
            }
            // Alles auf einen Blick statt hinter Zeilen (Stefan, 26.12.2026, 13:32): wer, wann, wo. Die Zeit steht groß in der Farbe des
            // gewählten Objekts, die Angaben sind die Tasten.
            if isLead { part(T("Wer")) { faces } }
            part(T("Wann"), Fmt.dayLong(day)) { days }
            timeCard
            if !state.sites.isEmpty { part(T("Wo")) { sitePick } }
            FormCard { FormRow(id: "more", symbol: "text.alignleft", title: T("Aufgabe und Notiz"), value: what, missing: missingWhat && state.sites.isEmpty, open: $open) { morePick } }
        }
        .alert(T("Eingeplant, aber bitte prüfen"), isPresented: Binding(get: { !hints.isEmpty }, set: { if !$0 { hints = [] } })) {
            Button(T("Verstanden")) { dismiss() }
        } message: { Text(hints.joined(separator: "\n")) }
        .onAppear { if who.isEmpty { who = members.first(where: { $0.email.lowercased() != state.me?.email.lowercased() })?.email ?? members.first?.email ?? "" } }
    }

    private func part<C: View>(_ title: String, _ value: String = "", @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).sectionHead()
                Spacer(minLength: 8)
                if !value.isEmpty { Text(value).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).contentTransition(.numericText()) }
            }
            content()
        }
    }

    @State private var turning = ""
    private var minutes: Int {
        let c = Calendar.current
        func m(_ d: Date) -> Int { c.component(.hour, from: d) * 60 + c.component(.minute, from: d) }
        let d = m(end) - m(start)
        return d > 0 ? d : d + 1440
    }

    /// Beginn und Ende groß im Verlauf des Objekts. Ein Tipp auf eine Zeit klappt das Rad darunter auf.
    private var timeCard: some View {
        VStack(spacing: 14) {
            HStack(spacing: 12) {
                clock("start", T("Beginn"), start)
                VStack(spacing: 5) {
                    Text(Fmt.duration(ms: Double(minutes) * 60_000)).font(.pt(15, .semibold)).contentTransition(.numericText()).lineLimit(1).fixedSize()
                    Capsule().fill(Palette.ink.opacity(0.14)).frame(height: 3)
                }
                clock("end", T("Ende"), end)
            }
            // Schneller als das Rad (Stefan, 30.12.2026, 14:19): ein Tipp auf eine Zeit zeigt Schritte von 15 Minuten und einer Stunde.
            if !turning.isEmpty {
                HStack(spacing: 8) {
                    ForEach([-60, -15, 15, 60], id: \.self) { step in
                        Button { Haptics.select(); withAnimation(.schifta) { nudge(step) } } label: {
                            Text(stepName(step)).font(.fixed(15, .semibold)).foregroundStyle(Palette.ink)
                                .frame(maxWidth: .infinity, minHeight: 40).background(Palette.wellKey, in: Capsule())
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .transition(.opacity)
            }
            if !turning.isEmpty {
                DatePicker("", selection: turning == "start" ? $start : $end, displayedComponents: .hourAndMinute)
                    .datePickerStyle(.wheel).labelsHidden().environment(\.locale, Locale(identifier: "de_DE"))
                    .frame(height: 150).clipped().transition(.opacity)
            }
            // Die Dauer mit einem Tipp: das Ende rückt, der Beginn bleibt.
            HStack(spacing: 8) {
                ForEach([2, 3, 4, 6, 8], id: \.self) { h in
                    let on = minutes == h * 60
                    Button { Haptics.select(); withAnimation(.schifta) { end = start.addingTimeInterval(Double(h) * 3600); turning = "" } } label: {
                        Text(T("%d h", h)).font(.fixed(15, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 40).background(on ? Palette.picked : Palette.wellKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            HStack(spacing: 8) {
                ForEach(presets, id: \.0) { p in
                    let on = isPreset(p)
                    Button { Haptics.select(); withAnimation(.schifta) { apply(p.1, p.2); turning = "" } } label: {
                        Text(T(p.0)).font(.pt(15, .semibold)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
                            .frame(maxWidth: .infinity, minHeight: 40).background(on ? Palette.picked : Palette.wellKey, in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .foregroundStyle(Palette.ink).padding(18)
        .background { SunkGround(tone: site.isEmpty ? nil : SiteIconStore.shared.color(for: site), radius: 28).id(site).transition(.opacity) }
    }
    /// Die gewählte Zeit um Minuten verschieben. Beim Beginn wandert das Ende mit, damit die Dauer bleibt.
    private func nudge(_ step: Int) {
        let by = Double(step) * 60
        if turning == "start" { start = start.addingTimeInterval(by); end = end.addingTimeInterval(by) } else { end = end.addingTimeInterval(by) }
    }
    private func stepName(_ step: Int) -> String {
        let sign = step < 0 ? "−" : "+"
        return abs(step) >= 60 ? "\(sign)1 h" : "\(sign)\(abs(step)) min"
    }

    private func clock(_ id: String, _ label: String, _ d: Date) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { turning = turning == id ? "" : id } } label: {
            Text(timeFormat.string(from: d)).font(.pt(34, .heavy)).tracking(-1).contentTransition(.numericText()).lineLimit(1).fixedSize()
                .opacity(turning.isEmpty || turning == id ? 1 : 0.55).frame(minHeight: 48).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label).accessibilityValue(timeFormat.string(from: d))
    }

    private var morePick: some View {
        VStack(spacing: 10) {
            TextField(T("z. B. Grundreinigung"), text: $what).fieldStyle()
            TextField(T("Notiz"), text: $note, axis: .vertical).lineLimit(2...8).fieldStyle()
            DatePicker(T("Anderer Tag"), selection: $day, displayedComponents: .date).font(Typo.body).foregroundStyle(Palette.ink).padding(.top, 4)
        }
    }

    /// Läuft bis an den Rand, nichts wird mitten im Inhalt abgeschnitten.
    private var faces: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(members) { m in FaceChip(name: m.displayName, email: m.email, on: who == m.email) { who = m.email } }
                // Noch niemand im Team (Stefan, 26.12.2026): neben dem eigenen Bild steht das Einladen.
                if state.lens == .admin, members.count <= 1 {
                    Button { Haptics.tap(); inviting = true } label: {
                        Label(T("Einladen"), systemImage: "plus").font(Typo.strong).foregroundStyle(Palette.ink).padding(.horizontal, 18).frame(height: 46).background(Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 24)
        }
        .scrollClipDisabled().padding(.horizontal, -24)
        .sheet(isPresented: $inviting) { InviteSheet().schiftaSheet() }
    }
    private var days: some View {
        ScrollViewReader { proxy in
            ScrollView(.horizontal, showsIndicators: false) {
                LazyHStack(spacing: 8) { ForEach(dayStrip, id: \.self) { d in dayTile(d).id(d) } }
                    .padding(.horizontal, 24)
            }
            .frame(height: 74).padding(.horizontal, -24)
            // Der gewählte Tag ist immer zu sehen, auch wenn er weit voraus liegt (vorher endete die Reihe nach drei Wochen).
            .onAppear { proxy.scrollTo(Calendar.current.startOfDay(for: day), anchor: .center) }
            .onChange(of: day) { _, d in withAnimation(.schifta) { proxy.scrollTo(Calendar.current.startOfDay(for: d), anchor: .center) } }
        }
    }
    private func dayTile(_ d: Date) -> some View {
        let on = Calendar.current.isDate(d, inSameDayAs: day)
        return Button { Haptics.select(); withAnimation(.schifta) { day = d } } label: {
            VStack(spacing: 4) {
                Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .heavy)).foregroundStyle(on ? Palette.pickedInk.opacity(0.75) : Palette.faint)
                Text("\(Calendar.current.component(.day, from: d))").font(.pt(21, .heavy)).foregroundStyle(on ? Palette.pickedInk : Palette.ink)
            }
            .frame(width: 58, height: 74)
            .background(on ? Palette.picked : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
    private var sitePick: some View {
        WrapRow(spacing: 8) {
            ForEach(state.sites) { s in
                PickChip(title: s.name, on: site == s.name, go: { site = site == s.name ? "" : s.name }) { SitePhotoBadge(name: s.name, size: 32).padding(.leading, -11) }
            }
        }
    }

    private func save() {
        if needsSite {
            if state.sites.count == 1 { site = state.sites[0].name } else { Haptics.notify(.warning); error = T("Für welches Objekt ist der Einsatz?"); return }
        }
        busy = true; error = nil
        let f = timeFormat
        let title = what.trimmingCharacters(in: .whitespaces).isEmpty ? site : what.trimmingCharacters(in: .whitespaces)
        Task {
            do {
                var found: [String] = []
                if isLead {
                    var body: [String: Any] = ["kind": "schedule", "forEmail": who, "title": title, "startTime": f.string(from: start), "endTime": f.string(from: end), "dates": [Fmt.dayKey(day)]]
                    if !site.isEmpty { body["label"] = site }
                    if !note.isEmpty { body["note"] = note }
                    let (data, _) = try await state.api.raw("POST", "api/admin/assign", body: body)
                    found = (try? JSONDecoder().decode(Assigned.self, from: data))?.warnings ?? []
                } else {
                    var body: [String: Any] = ["date": Fmt.dayKey(day), "startTime": f.string(from: start), "endTime": f.string(from: end), "title": title]
                    if !site.isEmpty { body["label"] = site }
                    _ = try await state.api.raw("POST", "api/schedule", body: body)
                }
                planned?(PlannedEntry(email: isLead ? who : (state.me?.email ?? ""), date: Fmt.dayKey(day), startTime: f.string(from: start), endTime: f.string(from: end), label: site, title: title))
                await onDone()
                if found.isEmpty { dismiss() } else { Haptics.tap(); hints = found }
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}
