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
    static let palette: [Color] = [Color(hex: 0x3A4A5C), Color(hex: 0x58738F), Color(hex: 0x44596F), Color(hex: 0x8E5CE6), Color(hex: 0xD6A21E), Color(hex: 0xD6477A), Color(hex: 0x1FA7B5), Color(hex: 0x7A8B2E)]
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
    enum Mode: Int { case day, week, month }

    @State private var mode: Mode = .month
    @State private var selected = Date()
    @State private var members: [CalMember] = []
    @State private var absences: [AbsenceEntry] = []
    @State private var filter: String?
    @State private var showNew = false
    @State private var quickPlanning = false
    @State private var detail: ShiftTarget?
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

    private var weekDays: [Date] {
        let weekday = (cal.component(.weekday, from: selected) + 5) % 7
        let monday = cal.date(byAdding: .day, value: -weekday, to: cal.startOfDay(for: selected)) ?? selected
        return (0..<7).compactMap { cal.date(byAdding: .day, value: $0, to: monday) }
    }

    private var headline: String {
        switch mode {
        case .month: return Fmt.month(selected)
        case .week:
            let d = weekDays
            return "\(Fmt.date(d.first ?? selected).prefix(5)) – \(Fmt.date(d.last ?? selected).prefix(5))"
        case .day: return Fmt.dayLong(selected)
        }
    }

    // MARK: Aufbau

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                header
                modePicker
                if isLead { personFilter }
                VStack(alignment: .leading, spacing: 18) {
                    switch mode {
                    case .month: monthGrid; daySection(selected)
                    case .week: weekStrip; ForEach(weekDays, id: \.self) { daySection($0, compact: true) }
                    case .day: daySection(selected)
                    }
                }
                .id(mode).transition(.opacity)
            }
            .animation(.soft, value: mode)
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 20)
            .padding(.bottom, 120)
        }
        .avenPullAtEnd(state.lens != .client)
        .pageBackground()
        .task(id: windowKey) { await load() }
        .task(id: cal.component(.year, from: selected)) {
            struct R: Decodable { var holidays: [String: String]? }
            let y = String(cal.component(.year, from: selected))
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

    private var windowKey: String { Fmt.dayKey(monthStart) }

    private var header: some View {
        HStack(spacing: 8) {
            Text(headline).font(.pt(28, .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.6).contentTransition(.opacity)
            Spacer(minLength: 6)
            controls
        }
    }

    @ViewBuilder
    private var controls: some View {
        Group {
            roundButton("chevron.left") { step(-1) }
            Button { withAnimation(.schifta) { selected = Date() } } label: {
                Text(T("Heute")).font(Typo.strong).foregroundStyle(Palette.ink)
                    .padding(.horizontal, 14).frame(height: 40).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle())
            roundButton("chevron.right") { step(1) }
        }
    }

    private func roundButton(_ symbol: String, filled: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol).font(.mark(15, .bold))
                .foregroundStyle(filled ? Palette.startGlyph : Palette.ink)
                .frame(width: 40, height: 40)
                .background(filled ? Palette.live : Palette.fill, in: Circle())
        }
        .buttonStyle(PressStyle())
    }

    private func step(_ n: Int) {
        let unit: Calendar.Component = mode == .month ? .month : (mode == .week ? .weekOfYear : .day)
        withAnimation(.schifta) { selected = cal.date(byAdding: unit, value: n, to: selected) ?? selected }
    }

    private var modePicker: some View {
        Picker("", selection: $mode) {
            Text(T("Tag")).tag(Mode.day)
            Text(T("Woche")).tag(Mode.week)
            Text(T("Monat")).tag(Mode.month)
        }
        .pickerStyle(.segmented)
    }

    private var personFilter: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                filterChip(T("Alle"), selected: filter == nil) { filter = nil }
                ForEach(members) { m in
                    Button { filter = (filter == m.email.lowercased() ? nil : m.email.lowercased()) } label: {
                        HStack(spacing: 8) {
                            // Nur Gesicht oder Initialen mit weißem Rand, keine Farbe (Stefan, 16.12.2026). Oben, unten und links gleich viel Luft.
                            Avatar(name: m.displayName, size: 34, email: m.email)
                                .padding(2).background(Palette.lift, in: Circle())
                            Text(m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName)
                                .font(Typo.strong).foregroundStyle(filter == m.email.lowercased() ? Palette.startGlyph : Palette.ink)
                        }
                        .padding(.leading, 4).padding(.trailing, 16).frame(height: 46)
                        .background(filter == m.email.lowercased() ? Palette.action : Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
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
            HStack(spacing: 0) {
                ForEach(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], id: \.self) { d in
                    Text(d).font(.pt(14, .heavy)).foregroundStyle(Palette.faint).frame(maxWidth: .infinity)
                }
            }
            let days = monthDays
            ForEach(0..<(days.count / 7), id: \.self) { row in
                HStack(spacing: 4) {
                    ForEach(0..<7, id: \.self) { col in
                        if let d = days[row * 7 + col] { dayCell(d) } else { Color.clear.frame(maxWidth: .infinity, minHeight: 54) }
                    }
                }
            }
            legend.padding(.top, 10).padding(.bottom, 4)
        }
        .padding(12)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 30, style: .continuous)).environment(\.onCard, true)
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

    private static let doneTint = Color(light: 0xF6E6C8, dark: 0x3A3426)
    private static let doneInk = Color(light: 0x946A28, dark: 0xE9C98C)

    private func doneOn(_ k: String) -> Bool {
        if isLead { return members.contains { m in (m.shifts ?? []).contains { ($0.date ?? "") == k && $0.status == "done" } } }
        return state.shifts.contains { $0.isDone && ($0.startDate.map { Fmt.dayKey($0) } ?? "") == k }
    }

    private func dayCell(_ d: Date) -> some View {
        let k = key(d)
        let isSel = cal.isDate(d, inSameDayAs: selected)
        let isToday = cal.isDateInToday(d)
        let colors = dots(k, selected: isSel)
        return VStack(spacing: 4) {
            Text("\(cal.component(.day, from: d))")
                .font(.pt(15, .semibold))
                .foregroundStyle(isSel ? Palette.startGlyph : (isToday || holidays[k] != nil ? Palette.live : Palette.ink))
            HStack(spacing: 3) {
                if doneOn(k) { doneMark(isSel ? Palette.startGlyph : Self.doneInk) }
                ForEach(Array(colors.enumerated()), id: \.offset) { _, c in
                    Circle().fill(isSel ? Palette.startGlyph.opacity(0.92) : c).frame(width: 6, height: 6)
                }
            }
            .frame(height: 8)
            awayMark.opacity(absences(on: k).isEmpty ? 0 : 1)
        }
        .frame(maxWidth: .infinity, minHeight: 54)
        // Tage tragen ihre Fläche (Stefan, 26.12.2026, 07:37): geplanter Einsatz im Markenton getönt, Erledigtes in warmem Sand (08:34), damit es sich klar vom Blau abhebt.
        // Der gewählte Tag ist Graublau mit weißer Schrift; vorher im Dunkeln weiß auf weiß.
        .background(isSel ? Palette.action : (!colors.isEmpty ? Palette.send.opacity(0.24) : (doneOn(k) ? Self.doneTint : (isToday ? Palette.live.opacity(0.12) : Color.clear))),
                    in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .padding(2)
        .contentShape(Rectangle())
        .onTapGesture { withAnimation(.schifta) { selected = d } }
        .onLongPressGesture(minimumDuration: 0.4) {
            selected = d
            quickPlanning = true
            showNew = true
        }
        .sensoryFeedback(.impact(weight: .medium), trigger: quickPlanning)
    }

    private func doneMark(_ c: Color) -> some View {
        Image(systemName: "checkmark").font(.mark(8, .black)).foregroundStyle(c)
    }

    private var awayMark: some View { Capsule().fill(Palette.danger).frame(width: 18, height: 3) }

    /// Legende mit genau den Zeichen aus dem Raster. Wer welche Farbe hat, zeigen die Ringe oben
    /// in der Personen-Auswahl, darum hier keine zweite Namensreihe (Stefan, 15.12.2026).
    private var legend: some View {
        HStack(spacing: 0) {
            legendItem(T("Einsatz")) {
                HStack(spacing: -3) {
                    if isLead {
                        ForEach(Array(members.prefix(3).enumerated()), id: \.offset) { _, m in
                            Circle().fill(PersonColor.color(m.email, in: members)).frame(width: 10, height: 10)
                                .overlay(Circle().stroke(Palette.surface, lineWidth: 1.5))
                        }
                    } else { Circle().fill(Palette.live).frame(width: 9, height: 9) }
                }
            }
            Spacer(minLength: 6)
            legendItem(T("Erledigt")) { Image(systemName: "checkmark").font(.mark(11, .black)).foregroundStyle(Self.doneInk) }
            Spacer(minLength: 6)
            legendItem(T("Abwesend")) { awayMark }
        }
        .padding(.horizontal, 14).frame(minHeight: 42)
        .background(Palette.fill, in: Capsule())
    }

    private func legendItem<S: View>(_ t: String, @ViewBuilder _ sign: () -> S) -> some View {
        HStack(spacing: 7) {
            sign()
            Text(t).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).fixedSize()
        }
        .accessibilityElement(children: .combine)
    }

    // MARK: Woche

    private var weekStrip: some View {
        HStack(spacing: 6) {
            ForEach(weekDays, id: \.self) { d in
                let isSel = cal.isDate(d, inSameDayAs: selected)
                let n = items(on: key(d)).count
                Button { withAnimation(.schifta) { selected = d; } } label: {
                    VStack(spacing: 4) {
                        Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .heavy)).foregroundStyle(isSel ? Palette.startGlyph.opacity(0.8) : Palette.faint)
                        Text("\(cal.component(.day, from: d))").font(.pt(18, .heavy)).foregroundStyle(isSel ? Palette.startGlyph : Palette.ink)
                        Text(n > 0 ? "\(n)" : "·").font(.pt(14, .bold)).foregroundStyle(isSel ? Palette.startGlyph.opacity(0.9) : Palette.live)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 10)
                    .background(isSel ? Palette.ink : Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
                .buttonStyle(PressStyle())
            }
        }
    }

    // MARK: Tag

    @ViewBuilder
    private func daySection(_ d: Date, compact: Bool = false) -> some View {
        let k = key(d)
        let list = items(on: k)
        let away = absences(on: k)
        if !compact || !list.isEmpty || !away.isEmpty || holidays[k] != nil {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(cal.isDateInToday(d) ? T("Heute") + ", " + Fmt.dayShort(d) : Fmt.dayLong(d))
                        .font(Typo.section).foregroundStyle(Palette.ink)
                    Spacer()
                    if !list.isEmpty { Text("\(list.count)").font(Typo.strong).foregroundStyle(Palette.faint) }
                }
                if let h = holidays[k] { Text(h).font(Typo.strong).foregroundStyle(Palette.live) }
                if list.isEmpty && away.isEmpty && holidays[k] == nil {
                    Text(T("Nichts geplant.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
                ForEach(away) { a in
                    HStack(spacing: 10) {
                        Image(systemName: a.kind == "krank" ? "cross.case.fill" : "airplane").foregroundStyle(Palette.danger)
                        Text(AbsencesView.who(a, me: state.me?.email))
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                        Spacer()
                        if a.status == "offen" || a.status == "beantragt" { Text(T("Beantragt")).font(Typo.small).foregroundStyle(Palette.faint) }
                    }
                    .padding(14).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                }
                ForEach(list) { item in row(item) }
            }
        }
    }

    private func row(_ item: CalItem) -> some View {
        Button { detail = .entry(item.entry) } label: {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.entry.startTime ?? "").font(.pt(18, .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
                    if let end = item.entry.endTime, !end.isEmpty {
                        Text(end).font(Typo.small).monospacedDigit().foregroundStyle(Palette.faint)
                    }
                }
                .lineLimit(1).fixedSize(horizontal: true, vertical: false)
                .frame(minWidth: 58, alignment: .leading)
                RoundedRectangle(cornerRadius: 2).fill(item.member.map { PersonColor.color($0.email, in: members) } ?? Palette.live).frame(width: 4)
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.entry.label ?? item.entry.title ?? T("Einsatz")).font(Typo.strong).foregroundStyle(Palette.ink)
                    if let t = item.entry.title, let l = item.entry.label, t != l { Text(t).font(Typo.small).foregroundStyle(Palette.soft) }
                    if let c = item.entry.employerName { Text(c).font(Typo.small).foregroundStyle(Palette.soft) }
                    if item.entry.request?.status == "offen" {
                        Text(item.entry.request?.kind == "absage" ? T("Absage angefragt") : T("Verschieben angefragt")).font(.pt(15, .bold)).foregroundStyle(Palette.live)
                    }
                    if let m = item.member {
                        HStack(spacing: 6) {
                            Avatar(name: m.displayName, size: 20, email: m.email)
                            Text(m.displayName).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.mark(13, .bold)).foregroundStyle(Palette.faint)
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous)).environment(\.onCard, true)
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Laden

    private func load() async {
        let start = cal.date(byAdding: .day, value: -7, to: monthStart) ?? monthStart
        let end = cal.date(byAdding: .day, value: 40, to: monthStart) ?? monthStart
        if isLead {
            if let res: CalResponse = try? await state.api.get("api/admin/calendar", query: ["from": Fmt.dayKey(start), "to": Fmt.dayKey(end)]) {
                members = res.members ?? []
            }
        }
        if let res: AbsencesList = try? await state.api.get("api/absences") { absences = res.absences ?? [] }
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
        let base = Calendar.current.startOfDay(for: Date())
        return (0..<21).compactMap { Calendar.current.date(byAdding: .day, value: $0, to: base) }
    }
    private func isPreset(_ p: (String, String, String)) -> Bool {
        timeFormat.string(from: start) == p.1 && timeFormat.string(from: end) == p.2
    }
    private var timeText: String { timeFormat.string(from: start) + " " + T("bis") + " " + timeFormat.string(from: end) }
    private var missingWhat: Bool { site.isEmpty && what.trimmingCharacters(in: .whitespaces).isEmpty }

    var body: some View {
        FormSheet(title: T("Einsatz planen"), button: T("Einplanen"), ready: canSave, busy: busy, error: error, go: save) {
            if isLead { faces }
            days
            FormCard {
                FormRow(id: "time", symbol: "clock.fill", title: T("Uhrzeit"), value: timeText, open: $open) { timePick }
                if !state.sites.isEmpty {
                    FormRow(id: "site", symbol: "building.2.fill", title: T("Objekt"), value: site.isEmpty ? T("Auswählen") : site, missing: missingWhat, open: $open) { sitePick }
                }
                FormRow(id: "more", symbol: "ellipsis", title: T("Mehr"), value: what, open: $open) { morePick }
            }
        }
        .onAppear { if who.isEmpty { who = members.first(where: { $0.email.lowercased() != state.me?.email.lowercased() })?.email ?? members.first?.email ?? "" } }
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
            HStack(spacing: 14) {
                ForEach(members) { m in face(m) }
                // Noch niemand im Team (Stefan, 26.12.2026): neben dem eigenen Bild steht ein Kreis mit Plus zum Einladen.
                if state.lens == .admin, members.count <= 1 {
                    Button { Haptics.tap(); inviting = true } label: {
                        VStack(spacing: 10) {
                            Image(systemName: "plus").font(.mark(22, .semibold)).foregroundStyle(Palette.ink)
                                .frame(width: 60, height: 60).background(Palette.fill, in: Circle())
                            Text(T("Einladen")).font(.pt(15, .bold)).foregroundStyle(Palette.soft).lineLimit(1)
                        }
                        .frame(width: 74)
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.horizontal, 18).padding(.vertical, 6)
        }
        .padding(.horizontal, -24)
        .sheet(isPresented: $inviting) { InviteSheet().presentationDetents(Metrics.tall).schiftaSheet() }
    }
    private func face(_ m: CalMember) -> some View {
        let on = who == m.email
        return Button { Haptics.select(); withAnimation(.schifta) { who = m.email } } label: {
            VStack(spacing: 10) {
                Avatar(name: m.displayName, size: 60, email: m.email)
                    .overlay(Circle().stroke(on ? Palette.ink : .clear, lineWidth: 3).padding(-5))
                    .opacity(on ? 1 : 0.6)
                Text(m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName)
                    .font(.pt(15, .bold)).foregroundStyle(on ? Palette.ink : Palette.soft).lineLimit(1)
            }
            .frame(width: 74)
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
    private var days: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) { ForEach(dayStrip, id: \.self) { d in dayTile(d) } }
                .padding(.horizontal, 24)
        }
        .padding(.horizontal, -24)
    }
    private func dayTile(_ d: Date) -> some View {
        let on = Calendar.current.isDate(d, inSameDayAs: day)
        return Button { Haptics.select(); withAnimation(.schifta) { day = d } } label: {
            VStack(spacing: 4) {
                Text(String(Fmt.dayShort(d).prefix(2))).font(.pt(14, .heavy)).foregroundStyle(on ? Palette.startGlyph.opacity(0.75) : Palette.faint)
                Text("\(Calendar.current.component(.day, from: d))").font(.pt(21, .heavy)).foregroundStyle(on ? Palette.startGlyph : Palette.ink)
            }
            .frame(width: 58, height: 74)
            .background(on ? Palette.ink : Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
    private var timePick: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(spacing: 8) {
                ForEach(presets, id: \.0) { p in PickChip(T(p.0), on: isPreset(p)) { apply(p.1, p.2) } }
            }
            HStack(spacing: 10) {
                DatePicker(T("Beginn"), selection: $start, displayedComponents: .hourAndMinute).labelsHidden()
                Text(T("bis")).font(Typo.body).foregroundStyle(Palette.soft)
                DatePicker(T("Ende"), selection: $end, displayedComponents: .hourAndMinute).labelsHidden()
            }
        }
    }
    private var sitePick: some View {
        WrapRow(spacing: 8) {
            ForEach(state.sites) { s in
                PickChip(title: s.name, on: site == s.name, go: { site = site == s.name ? "" : s.name }) { SitePhotoBadge(name: s.name, size: 28).padding(.leading, -8) }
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
