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

enum PersonColor {
    static let palette: [Color] = [Color(hex: 0x3F7EE7), Color(hex: 0xD9622B), Color(hex: 0x2FA36B), Color(hex: 0x8E5CE6), Color(hex: 0xD6A21E), Color(hex: 0xD6477A), Color(hex: 0x1FA7B5), Color(hex: 0x5D7A98)]
    static func color(_ email: String, in members: [CalMember]) -> Color {
        let i = members.firstIndex { $0.email.lowercased() == email.lowercased() } ?? abs(email.hashValue)
        return palette[i % palette.count]
    }
}

private struct CalItem: Identifiable {
    let id: String
    let entry: ScheduleEntry
    let member: CalMember?
}

private struct AbsencesList: Decodable { var absences: [AbsenceEntry]? }

/// Kalender nativ (Mitarbeit und Leitung): Monat, Woche, Tag. Die Leitung sieht das
/// ganze Team mit Fotos, filtert nach Person und plant Einsätze; Mitarbeit sieht den
/// eigenen Plan. Abwesenheiten stehen mit drin.
struct CalendarNativeView: View {
    @EnvironmentObject private var state: AppState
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
    @State private var filter: String?
    @State private var showNew = false
    @State private var quickPlanning = false
    @State private var detail: ShiftTarget?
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
                for e in m.entries ?? [] { out.append(CalItem(id: m.id + e.id, entry: e, member: m)) }
            }
        } else {
            for e in state.schedule { out.append(CalItem(id: e.id, entry: e, member: nil)) }
        }
        return out
    }

    private func items(on key: String) -> [CalItem] {
        items.filter { $0.entry.date == key }.sorted { ($0.entry.startTime ?? "") < ($1.entry.startTime ?? "") }
    }

    private func absences(on key: String) -> [AbsenceEntry] {
        absences.filter { $0.status != "abgelehnt" && $0.from <= key && $0.to >= key }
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

    // MARK: Aufbau

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                // Bei einer einzigen Person gibt es nichts zu filtern.
                if isLead, members.count > 1 { personFilter }
                VStack(alignment: .leading, spacing: 18) {
                    switch mode {
                    case .month, .list: monthGrid.swipeStep(step); daySection(selected)
                    case .week: header; weekStrip; weekList
                    case .day: header; weekStrip; dayPage.swipeStep(step)
                    }
                }
                .id(mode).transition(.opacity)
            }
            .animation(.soft, value: mode)
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 120)
        }
        .avenPullAtEnd(state.lens != .client)
        .pageBackground()
        .task(id: windowKey) { await load() }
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
            CalendarNewEntrySheet(date: selected, members: members.isEmpty ? [] : members) { await load(); await state.refreshSchedule() }
                .presentationDetents(Metrics.tall).schiftaSheet()
        }
        .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
    }

    /// Welcher Zeitraum geladen ist: der Monat um das, was zu sehen ist.
    private var anchor: Date { mode == .month ? monthStart : (cal.date(from: cal.dateComponents([.year, .month], from: weekDays.first ?? selected)) ?? monthStart) }
    private var windowKey: String { Fmt.dayKey(anchor) }

    /// EIN Kopf statt zweier Umschalter (Stefan, 26.12.2026, 12:10: „ultra modern neu, ohne zwei Tabs extra"): der Zeitraum selbst
    /// ist die Taste für die Ansicht, rechts blättert eine einzige Kapsel. Gewischt wird weiterhin direkt im Plan.
    /// Seit 13:32 steht er nicht mehr als zweite Überschrift unter „Plan", sondern im Kalender selbst: Monat links, blättern rechts,
    /// „Heute" nur, wenn man woanders ist.
    private var header: some View {
        PlanHead(text: headline, mode: $mode) {
            HStack(spacing: 6) {
                if !cal.isDateInToday(selected) {
                    Button { Haptics.tap(); withAnimation(.schifta) { selected = Date(); lead = key(monday(Date())) } } label: {
                        Text(T("Heute")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink)
                            .padding(.horizontal, 14).frame(height: 38).background(Palette.fill, in: Capsule()).frame(height: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle()).transition(.opacity.combined(with: .scale(scale: 0.9)))
                }
                turn("chevron.left", T("Zurück")) { step(-1) }
                turn("chevron.right", T("Weiter")) { step(1) }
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

    private var personFilter: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                filterChip(T("Alle"), selected: filter == nil) { filter = nil }
                ForEach(members) { m in
                    FaceChip(name: m.displayName, email: m.email, on: filter == m.email.lowercased()) { filter = (filter == m.email.lowercased() ? nil : m.email.lowercased()) }
                }
            }
        }
        // Ringe und Schatten nicht abschneiden, die Reihe läuft bis an den Rand.
        .scrollClipDisabled()
    }

    private func filterChip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(Typo.strong).foregroundStyle(selected ? Palette.startGlyph : Palette.ink)
                .padding(.horizontal, 20).frame(height: 46)
                .background(selected ? Palette.action : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Monat

    private var monthGrid: some View {
        VStack(spacing: 6) {
            header.padding(.leading, 8).padding(.trailing, 2).padding(.bottom, 8)
            HStack(spacing: 0) {
                ForEach(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], id: \.self) { d in
                    Text(d).font(.pt(14, .medium)).foregroundStyle(Palette.faint).frame(maxWidth: .infinity)
                }
            }
            let days = monthDays
            VStack(spacing: 4) {
            ForEach(0..<(days.count / 7), id: \.self) { row in
                HStack(spacing: 4) {
                    ForEach(0..<7, id: \.self) { col in
                        if let d = days[row * 7 + col] { dayCell(d) } else { Color.clear.frame(minWidth: 0, maxWidth: .infinity, minHeight: 58) }
                    }
                }
            }
            }
            .id(monthStart)
            .transition(.asymmetric(insertion: .offset(x: ahead ? 60 : -60).combined(with: .opacity), removal: .opacity))
            legend.padding(.top, 10).padding(.bottom, 4)
        }
        .padding(12)
        .cardGround(30).environment(\.onCard, true)
    }

    /// Punkte je Tag: Leitung = eine Farbe je Person, sonst orange. Erledigt und abwesend haben eigene Zeichen.
    private func dots(_ k: String, selected: Bool) -> [Color] {
        var out: [Color] = []
        let list = items(on: k)
        if isLead {
            var seen = Set<String>()
            for it in list { if let m = it.member, seen.insert(m.email.lowercased()).inserted { out.append(PersonColor.color(m.email, in: members)) } }
        } else if !list.isEmpty { out.append(Palette.live) }
        return Array(out.prefix(4))
    }

    private static let doneInk = Color(light: 0x5D7A98, dark: 0x9DB4CC)

    private func doneOn(_ k: String) -> Bool {
        if isLead { return members.contains { m in (m.shifts ?? []).contains { ($0.date ?? "") == k && $0.status == "done" } } }
        return state.shifts.contains { $0.isDone && ($0.startDate.map { Fmt.dayKey($0) } ?? "") == k }
    }

    private func dayCell(_ d: Date) -> some View {
        let k = key(d)
        let isSel = cal.isDate(d, inSameDayAs: selected)
        let isToday = cal.isDateInToday(d)
        let colors = dots(k, selected: isSel), done = doneOn(k), away = !absences(on: k).isEmpty, feast = holidays[k] != nil
        // Größer und mit genau EINEM Zeichen je Tag (Stefan, 26.12.2026, 13:16: „mit den Punkten klappt das nicht"): eine kurze Linie, geteilt in
        // so viele Farben, wie Leute eingeteilt sind. Sie ist immer gleich breit und kann nicht mehr aus dem Feld laufen. Ist alles getan,
        // steht dort der Haken. Ein Feiertag färbt die Zahl; welcher es ist, steht unter dem Kalender.
        return VStack(spacing: 7) {
            Text("\(cal.component(.day, from: d))")
                .font(.pt(18, isSel || isToday ? .bold : .semibold)).tracking(-0.3).monospacedDigit()
                .foregroundStyle(isSel ? Palette.startGlyph : feast ? Spark.orange : isToday ? Palette.link : Palette.ink)
            Group {
                if !colors.isEmpty || away {
                    HStack(spacing: 2) {
                        ForEach(Array(colors.enumerated()), id: \.offset) { _, c in Rectangle().fill(isSel ? Palette.startGlyph : c) }
                        if away { Rectangle().fill(isSel ? Color(hex: 0xFFB4AE) : Palette.danger) }
                    }
                    .frame(width: 26, height: 5).clipShape(Capsule())
                } else if done {
                    Image(systemName: "checkmark").font(.fixed(11, .heavy)).foregroundStyle(isSel ? Palette.startGlyph : Self.doneInk)
                } else { Color.clear }
            }
            .frame(height: 10)
        }
        .frame(minWidth: 0, maxWidth: .infinity, minHeight: 58)
        // Nur der gewählte Tag trägt eine volle Fläche und der heutige eine zarte; alles andere steht frei.
        .background { if isSel { RoundedRectangle(cornerRadius: 19, style: .continuous).fill(Palette.action.gradient) } else if isToday { RoundedRectangle(cornerRadius: 19, style: .continuous).fill(Palette.link.opacity(0.12)) } }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Fmt.dayLong(d) + (holidays[k].map { ", " + $0 } ?? "") + (items(on: k).isEmpty ? (done ? ", " + T("Erledigt") : "") : ", " + (items(on: k).count == 1 ? T("1 Einsatz") : T("%d Einsätze", items(on: k).count))))
        .accessibilityAddTraits(isSel ? [.isButton, .isSelected] : .isButton)
        .contentShape(Rectangle())
        .onTapGesture { withAnimation(.schifta) { selected = d } }
        .onLongPressGesture(minimumDuration: 0.4) {
            selected = d
            quickPlanning = true
            showNew = true
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: quickPlanning)
    }

    private var awayMark: some View { Capsule().fill(Palette.danger).frame(width: 18, height: 5) }

    /// Legende mit genau den Zeichen aus dem Raster. Wer welche Farbe hat, zeigen die Ringe oben
    /// in der Personen-Auswahl, darum hier keine zweite Namensreihe (Stefan, 15.12.2026).
    private var legend: some View {
        HStack(spacing: 0) {
            legendItem(T("Einsatz")) {
                HStack(spacing: 2) {
                    if isLead, members.count > 1 { ForEach(Array(members.prefix(3).enumerated()), id: \.offset) { _, m in Rectangle().fill(PersonColor.color(m.email, in: members)) } }
                    else { Rectangle().fill(Palette.live) }
                }
                .frame(width: 24, height: 5).clipShape(Capsule())
            }
            Spacer(minLength: 6)
            legendItem(T("Erledigt")) { Image(systemName: "checkmark").font(.mark(11, .black)).foregroundStyle(Self.doneInk) }
            Spacer(minLength: 6)
            legendItem(T("Abwesend")) { awayMark }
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
        let isSel = cal.isDate(d, inSameDayAs: selected), today = cal.isDateInToday(d), n = items(on: k).count
        let ink = isSel ? Palette.startGlyph : today ? Palette.action : Palette.ink
        return Button { Haptics.select(); withAnimation(.schifta) { selected = d } } label: {
            VStack(spacing: 3) {
                Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .medium)).foregroundStyle(isSel ? Palette.startGlyph.opacity(0.85) : Palette.soft)
                Text("\(cal.component(.day, from: d))").font(.pt(18, .semibold)).monospacedDigit().foregroundStyle(ink)
                Group {
                    if let h = holidays[k] {
                        Image(systemName: HolidaySign.symbol(h)).font(.mark(13, .semibold)).foregroundStyle(isSel ? Palette.startGlyph : Palette.link)
                    } else if n > 0 {
                        Text("\(n)").font(.fixed(12, .semibold)).foregroundStyle(isSel ? Palette.action : Palette.startGlyph)
                            .frame(minWidth: 20, minHeight: 20).background(isSel ? Palette.startGlyph : Palette.action, in: Circle())
                    } else { Color.clear }
                }
                .frame(height: 20)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(isSel ? Palette.action : today ? Palette.action.opacity(0.14) : Palette.surface, in: RoundedRectangle(cornerRadius: 20, style: .continuous))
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
                Text("\(cal.component(.day, from: d))").font(.pt(20, .heavy)).tracking(-0.4).monospacedDigit()
            }
            .foregroundStyle(today ? Palette.startGlyph : Palette.ink)
            .frame(width: 48, height: 56)
            .background(today ? Palette.action : Palette.fill, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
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
                    .frame(width: 40, height: 40).background(Palette.action.opacity(0.14), in: RoundedRectangle(cornerRadius: 13, style: .continuous))
                VStack(alignment: .leading, spacing: 1) {
                    Text(AbsencesView.who(a, me: state.me?.email)).font(.pt(17, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                    Text(a.status == "offen" || a.status == "beantragt" ? T("Beantragt") : T("Abwesend")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                }
                Spacer(minLength: 0)
            }
            .padding(8).padding(.trailing, 8)
            .cardGround(20)
        }
        ForEach(items(on: k)) { row($0) }
    }

    /// Ein ganzer Tag: oben in einer Zeile, wie viele Einsätze und Stunden es sind, darunter alles der Reihe nach.
    private var dayPage: some View {
        let k = key(selected), list = items(on: k)
        let minutes = list.reduce(0) { sum, i in
            guard let a = ShiftCard.minutes(i.entry.startTime), let b = ShiftCard.minutes(i.entry.endTime) else { return sum }
            return sum + (b > a ? b - a : b - a + 1440)
        }
        return VStack(alignment: .leading, spacing: 10) {
            if !list.isEmpty {
                HStack(spacing: 6) {
                    Text(list.count == 1 ? T("1 Einsatz") : T("%d Einsätze", list.count)).foregroundStyle(Palette.ink)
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
                Spacer(minLength: 0)
                if !items(on: k).isEmpty { Text("\(items(on: k).count)").font(Typo.heading).monospacedDigit().foregroundStyle(Palette.faint) }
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

    private func row(_ item: CalItem) -> some View {
        Button { detail = .entry(item.entry) } label: {
            // Dieselbe Karte wie in der Liste (Stefan, 26.12.2026, 08:39); hier kommen Person, Firma und offene Anfrage dazu.
            PlanFace(entry: item.entry) {
                if item.member != nil || item.entry.employerName != nil || item.entry.request?.status == "offen" {
                    HStack(spacing: 8) {
                        if let m = item.member {
                            Avatar(name: m.displayName, size: 24, email: m.email)
                            Text(m.displayName).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1)
                        }
                        if let c = item.entry.employerName { Text(c).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1) }
                        Spacer(minLength: 0)
                        if item.entry.request?.status == "offen" {
                            Text(item.entry.request?.kind == "absage" ? T("Absage angefragt") : T("Verschieben angefragt")).font(.pt(14, .semibold)).foregroundStyle(Palette.send).lineLimit(1)
                        }
                    }
                }
            }
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Laden

    private func load() async {
        let start = cal.date(byAdding: .day, value: -7, to: anchor) ?? anchor
        let end = cal.date(byAdding: .day, value: 40, to: anchor) ?? anchor
        if isLead {
            if let res: CalResponse = try? await state.api.get("api/admin/calendar", query: ["from": Fmt.dayKey(start), "to": Fmt.dayKey(end)]) {
                members = res.members ?? []
            }
        }
        if let res: AbsencesList = try? await state.api.get("api/absences") { absences = res.absences ?? [] }
    }
}

// MARK: - Kopf des Plans

/// Zeitraum groß, daneben ein kleiner Pfeil: ein Tipp öffnet die Ansichten Liste, Tag, Woche und Monat. Rechts, was die Seite braucht.
struct PlanHead<Side: View>: View {
    let text: String
    @Binding var mode: CalendarNativeView.Mode
    @ViewBuilder let side: Side
    private var words: (String, String) {
        guard let cut = text.lastIndex(of: " "), text[text.index(after: cut)...].count == 4, Int(text[text.index(after: cut)...]) != nil else { return (text, "") }
        return (String(text[..<cut]), String(text[cut...]))
    }
    var body: some View {
        HStack(spacing: 8) {
            Menu {
                Picker(T("Ansicht"), selection: $mode.animation(.soft)) {
                    ForEach(CalendarNativeView.Mode.allCases, id: \.self) { m in Label(m.title, systemImage: m.symbol).tag(m) }
                }
            } label: {
                HStack(spacing: 7) {
                    // „Februar" dunkel, „2027" leise dahinter.
                    (Text(words.0).foregroundStyle(Palette.ink) + Text(words.1).foregroundStyle(Palette.faint)).font(.pt(19, .semibold)).tracking(-0.3)
                        .lineLimit(1).minimumScaleFactor(0.65).contentTransition(.opacity)
                    Image(systemName: "chevron.down").font(.mark(11, .bold)).foregroundStyle(Palette.soft)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .accessibilityLabel(text + ", " + T("Ansicht")).accessibilityValue(mode.title)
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
            .background(LinearGradient(colors: [Color(hex: 0x7FA8D2), Color(hex: 0x3F6791)], startPoint: .topLeading, endPoint: .bottomTrailing), in: RoundedRectangle(cornerRadius: size * 0.3, style: .continuous))
            .accessibilityHidden(true)
    }
}

// MARK: - Einsatz planen

struct CalendarNewEntrySheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let date: Date
    let members: [CalMember]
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

    init(date: Date, members: [CalMember], presetSite: String = "", presetWho: String = "", onDone: @escaping () async -> Void) {
        self.date = date; self.members = members; self.onDone = onDone
        _day = State(initialValue: date)
        _site = State(initialValue: presetSite)
        _who = State(initialValue: presetWho)
    }

    private var isLead: Bool { state.lens == .admin }
    private var timeFormat: DateFormatter { let f = DateFormatter(); f.dateFormat = "HH:mm"; return f }
    private var canSave: Bool { (!isLead || !who.isEmpty) && (!site.isEmpty || !what.trimmingCharacters(in: .whitespaces).isEmpty) }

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
        FormSheet(title: T("Einsatz planen"), button: T("Einplanen"), ready: canSave, busy: busy, error: error, go: save) {
            // Alles auf einen Blick statt hinter Zeilen (Stefan, 26.12.2026, 13:32): wer, wann, wo. Die Zeit steht groß in der Farbe des
            // gewählten Objekts, die Angaben sind die Tasten.
            if isLead { part(T("Wer")) { faces } }
            part(T("Wann"), Fmt.dayLong(day)) { days }
            timeCard
            if !state.sites.isEmpty { part(T("Wo")) { sitePick } }
            FormCard { FormRow(id: "more", symbol: "text.alignleft", title: T("Aufgabe und Notiz"), value: what, missing: missingWhat && state.sites.isEmpty, open: $open) { morePick } }
        }
        .onAppear { if who.isEmpty { who = members.first(where: { $0.email.lowercased() != state.me?.email.lowercased() })?.email ?? members.first?.email ?? "" } }
    }

    private func part<C: View>(_ title: String, _ value: String = "", @ViewBuilder _ content: () -> C) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Text(title).sectionHead()
                Spacer(minLength: 8)
                if !value.isEmpty { Text(value).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).contentTransition(.numericText()) }
            }
            .padding(.horizontal, 4)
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
                    Text(Fmt.duration(ms: Double(minutes) * 60_000)).font(.pt(15, .semibold)).monospacedDigit().contentTransition(.numericText()).lineLimit(1).fixedSize()
                    Capsule().fill(.white.opacity(0.5)).frame(height: 3)
                }
                clock("end", T("Ende"), end)
            }
            if !turning.isEmpty {
                DatePicker("", selection: turning == "start" ? $start : $end, displayedComponents: .hourAndMinute)
                    .datePickerStyle(.wheel).labelsHidden().environment(\.colorScheme, .dark).environment(\.locale, Locale(identifier: "de_DE"))
                    .frame(height: 150).clipped().transition(.opacity)
            }
            HStack(spacing: 8) {
                ForEach(presets, id: \.0) { p in
                    let on = isPreset(p)
                    Button { Haptics.select(); withAnimation(.schifta) { apply(p.1, p.2); turning = "" } } label: {
                        Text(T(p.0)).font(.pt(15, .semibold)).foregroundStyle(on ? Color(hex: 0x16263B) : .white)
                            .frame(maxWidth: .infinity, minHeight: 40).background(.white.opacity(on ? 0.94 : 0.16), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        .foregroundStyle(.white).padding(18)
        .background { DoneGlow(tone: site.isEmpty ? nil : SiteIconStore.shared.color(for: site)).id(site).transition(.opacity).clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous)) }
    }
    private func clock(_ id: String, _ label: String, _ d: Date) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { turning = turning == id ? "" : id } } label: {
            Text(timeFormat.string(from: d)).font(.pt(34, .heavy)).tracking(-1).monospacedDigit().contentTransition(.numericText()).lineLimit(1).fixedSize()
                .opacity(turning.isEmpty || turning == id ? 1 : 0.55).frame(minHeight: 48).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(label).accessibilityValue(timeFormat.string(from: d))
    }

    private var morePick: some View {
        VStack(spacing: 10) {
            TextField(T("z. B. Grundreinigung"), text: $what).fieldStyle()
            TextField(T("Notiz"), text: $note, axis: .vertical).lineLimit(1...4).fieldStyle()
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
        .sheet(isPresented: $inviting) { InviteSheet().presentationDetents(Metrics.tall).schiftaSheet() }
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
                Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .heavy)).foregroundStyle(on ? Palette.startGlyph.opacity(0.75) : Palette.faint)
                Text("\(Calendar.current.component(.day, from: d))").font(.pt(21, .heavy)).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
            }
            .frame(width: 58, height: 74)
            .background(on ? Palette.action : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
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
        busy = true; error = nil
        let f = timeFormat
        let title = what.trimmingCharacters(in: .whitespaces).isEmpty ? site : what.trimmingCharacters(in: .whitespaces)
        Task {
            do {
                if isLead {
                    var body: [String: Any] = ["kind": "schedule", "forEmail": who, "title": title, "startTime": f.string(from: start), "endTime": f.string(from: end), "dates": [Fmt.dayKey(day)]]
                    if !site.isEmpty { body["label"] = site }
                    if !note.isEmpty { body["note"] = note }
                    _ = try await state.api.raw("POST", "api/admin/assign", body: body)
                } else {
                    var body: [String: Any] = ["date": Fmt.dayKey(day), "startTime": f.string(from: start), "endTime": f.string(from: end), "title": title]
                    if !site.isEmpty { body["label"] = site }
                    _ = try await state.api.raw("POST", "api/schedule", body: body)
                }
                await onDone()
                dismiss()
            } catch { self.error = state.handle(error) }
            busy = false
        }
    }
}
