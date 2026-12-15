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
    @State private var detail: ShiftTarget?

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
                switch mode {
                case .month: monthGrid; daySection(selected)
                case .week: weekStrip; ForEach(weekDays, id: \.self) { daySection($0, compact: true) }
                case .day: daySection(selected)
                }
            }
            .padding(.horizontal, Metrics.pagePadding)
            .padding(.top, 8)
            .padding(.bottom, 40)
        }
        .pageBackground()
        .task(id: windowKey) { await load() }
        .refreshable { await load(); await state.refreshSchedule() }
        .sheet(isPresented: $showNew) {
            CalendarNewEntrySheet(date: selected, members: members.isEmpty ? [] : members) { await load(); await state.refreshSchedule() }
                .presentationDetents([.large]).presentationDragIndicator(.visible).presentationCornerRadius(36)
        }
        .sheet(item: $detail) { ShiftDetailSheet(target: $0) }
    }

    private var windowKey: String { Fmt.dayKey(monthStart) }

    private var header: some View {
        HStack(spacing: 10) {
            Text(headline).font(.system(size: 30, weight: .heavy)).tracking(-0.8).foregroundStyle(Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.6)
            Spacer(minLength: 0)
            roundButton("chevron.left") { step(-1) }
            Button { withAnimation(.schifta) { selected = Date() } } label: {
                Text(T("Heute")).font(Typo.strong).foregroundStyle(Palette.ink)
                    .padding(.horizontal, 14).frame(height: 40).background(Palette.fill, in: Capsule())
            }
            .buttonStyle(PressStyle())
            roundButton("chevron.right") { step(1) }
            roundButton("plus", filled: true) { showNew = true }
        }
    }

    private func roundButton(_ symbol: String, filled: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: symbol).font(.system(size: 15, weight: .bold))
                .foregroundStyle(filled ? Color.white : Palette.ink)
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
                            Avatar(name: m.displayName, size: 26, email: m.email)
                            Text(m.displayName.split(separator: " ").first.map(String.init) ?? m.displayName)
                                .font(Typo.strong).foregroundStyle(filter == m.email.lowercased() ? .white : Palette.ink)
                        }
                        .padding(.leading, 5).padding(.trailing, 13).padding(.vertical, 5)
                        .background(filter == m.email.lowercased() ? Palette.ink : Palette.fill, in: Capsule())
                    }
                    .buttonStyle(PressStyle())
                }
            }
        }
    }

    private func filterChip(_ title: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).font(Typo.strong).foregroundStyle(selected ? .white : Palette.ink)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(selected ? Palette.ink : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    // MARK: Monat

    private var monthGrid: some View {
        VStack(spacing: 6) {
            HStack(spacing: 0) {
                ForEach(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"], id: \.self) { d in
                    Text(d).font(.system(size: 12, weight: .heavy)).foregroundStyle(Palette.faint).frame(maxWidth: .infinity)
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
        }
        .padding(12)
        .background(Palette.surface, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }

    private func dayCell(_ d: Date) -> some View {
        let k = key(d)
        let list = items(on: k)
        let isSel = cal.isDate(d, inSameDayAs: selected)
        let isToday = cal.isDateInToday(d)
        let away = !absences(on: k).isEmpty
        return Button { withAnimation(.schifta) { selected = d } } label: {
            VStack(spacing: 4) {
                Text("\(cal.component(.day, from: d))")
                    .font(.system(size: 16, weight: isToday || isSel ? .heavy : .semibold))
                    .foregroundStyle(isSel ? Color.white : (isToday ? Palette.live : Palette.ink))
                HStack(spacing: 3) {
                    ForEach(0..<min(3, list.count), id: \.self) { _ in
                        Circle().fill(isSel ? Color.white.opacity(0.9) : Palette.live).frame(width: 5, height: 5)
                    }
                    if away { Circle().fill(isSel ? Color.white.opacity(0.9) : Palette.danger).frame(width: 5, height: 5) }
                }
                .frame(height: 6)
            }
            .frame(maxWidth: .infinity, minHeight: 54)
            .background(isSel ? Palette.ink : (isToday ? Palette.live.opacity(0.12) : Color.clear), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }
        .buttonStyle(.plain)
    }

    // MARK: Woche

    private var weekStrip: some View {
        HStack(spacing: 6) {
            ForEach(weekDays, id: \.self) { d in
                let isSel = cal.isDate(d, inSameDayAs: selected)
                let n = items(on: key(d)).count
                Button { withAnimation(.schifta) { selected = d; } } label: {
                    VStack(spacing: 4) {
                        Text(String(Fmt.dayShort(d).prefix(2))).font(.system(size: 12, weight: .heavy)).foregroundStyle(isSel ? .white.opacity(0.8) : Palette.faint)
                        Text("\(cal.component(.day, from: d))").font(.system(size: 18, weight: .heavy)).foregroundStyle(isSel ? .white : Palette.ink)
                        Text(n > 0 ? "\(n)" : "·").font(.system(size: 12, weight: .bold)).foregroundStyle(isSel ? .white.opacity(0.9) : Palette.live)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 10)
                    .background(isSel ? Palette.ink : Palette.surface, in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
                .buttonStyle(.plain)
            }
        }
    }

    // MARK: Tag

    @ViewBuilder
    private func daySection(_ d: Date, compact: Bool = false) -> some View {
        let k = key(d)
        let list = items(on: k)
        let away = absences(on: k)
        if !compact || !list.isEmpty || !away.isEmpty {
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(cal.isDateInToday(d) ? T("Heute") + " · " + Fmt.dayShort(d) : Fmt.dayLong(d))
                        .font(Typo.section).foregroundStyle(Palette.ink)
                    Spacer()
                    if !list.isEmpty { Text("\(list.count)").font(Typo.strong).foregroundStyle(Palette.faint) }
                }
                if list.isEmpty && away.isEmpty {
                    Text(T("Nichts geplant.")).font(Typo.body).foregroundStyle(Palette.soft)
                }
                ForEach(away) { a in
                    HStack(spacing: 10) {
                        Image(systemName: a.kind == "krank" ? "cross.case.fill" : "airplane").foregroundStyle(Palette.danger)
                        Text("\(AbsencesView.kindLabel(a.kind))\(a.userName.map { " · " + $0 } ?? "")")
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                        Spacer()
                        if a.status == "offen" || a.status == "beantragt" { Text(T("Beantragt")).font(Typo.small).foregroundStyle(Palette.faint) }
                    }
                    .padding(14).background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 18, style: .continuous))
                }
                ForEach(list) { item in row(item) }
            }
        }
    }

    private func row(_ item: CalItem) -> some View {
        Button { detail = .entry(item.entry) } label: {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(item.entry.startTime ?? "").font(.system(size: 18, weight: .heavy)).monospacedDigit().foregroundStyle(Palette.ink)
                    if let end = item.entry.endTime, !end.isEmpty {
                        Text(end).font(Typo.small).monospacedDigit().foregroundStyle(Palette.faint)
                    }
                }
                .frame(width: 54, alignment: .leading)
                RoundedRectangle(cornerRadius: 2).fill(Palette.live).frame(width: 4)
                VStack(alignment: .leading, spacing: 4) {
                    Text(item.entry.label ?? item.entry.title ?? T("Einsatz")).font(Typo.strong).foregroundStyle(Palette.ink)
                    if let t = item.entry.title, let l = item.entry.label, t != l { Text(t).font(Typo.small).foregroundStyle(Palette.soft) }
                    if let m = item.member {
                        HStack(spacing: 6) {
                            Avatar(name: m.displayName, size: 20, email: m.email)
                            Text(m.displayName).font(Typo.small).foregroundStyle(Palette.soft)
                        }
                    }
                }
                Spacer(minLength: 0)
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .bold)).foregroundStyle(Palette.faint)
            }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Palette.surface, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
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
    @State private var site = ""
    @State private var what = ""
    @State private var note = ""
    @State private var start = Calendar.current.date(bySettingHour: 8, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var end = Calendar.current.date(bySettingHour: 16, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var busy = false
    @State private var error: String?

    init(date: Date, members: [CalMember], onDone: @escaping () async -> Void) {
        self.date = date; self.members = members; self.onDone = onDone
        _day = State(initialValue: date)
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

    private func lab(_ t: String) -> some View {
        Text(t).font(.system(size: 13, weight: .heavy)).textCase(.uppercase).foregroundStyle(Palette.faint)
    }

    private func chip(_ t: String, _ on: Bool, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(Typo.strong).foregroundStyle(on ? .white : Palette.ink)
                .padding(.horizontal, 16).padding(.vertical, 10)
                .background(on ? Palette.ink : Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 22) {
                    Text(T("Einsatz planen")).font(Typo.largeTitle).foregroundStyle(Palette.ink)
                    if isLead {
                        VStack(alignment: .leading, spacing: 10) {
                            lab(T("Für wen"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 10) {
                                    ForEach(members) { m in
                                        Button { who = m.email } label: {
                                            HStack(spacing: 8) {
                                                Avatar(name: m.displayName, size: 28, email: m.email)
                                                Text(m.displayName).font(Typo.strong).foregroundStyle(who == m.email ? .white : Palette.ink)
                                            }
                                            .padding(.leading, 6).padding(.trailing, 14).padding(.vertical, 6)
                                            .background(who == m.email ? Palette.ink : Palette.fill, in: Capsule())
                                        }
                                        .buttonStyle(PressStyle())
                                    }
                                }
                            }
                        }
                    }
                    VStack(alignment: .leading, spacing: 10) {
                        lab(T("Wann"))
                        DatePicker("", selection: $day, displayedComponents: .date).labelsHidden()
                        HStack(spacing: 8) {
                            ForEach(presets, id: \.0) { p in chip(T(p.0), false) { apply(p.1, p.2) } }
                        }
                        HStack {
                            DatePicker(T("Von"), selection: $start, displayedComponents: .hourAndMinute)
                            DatePicker(T("Bis"), selection: $end, displayedComponents: .hourAndMinute)
                        }
                        .font(Typo.body)
                    }
                    if !state.sites.isEmpty {
                        VStack(alignment: .leading, spacing: 10) {
                            lab(T("Objekt"))
                            ScrollView(.horizontal, showsIndicators: false) {
                                HStack(spacing: 8) {
                                    ForEach(state.sites) { s in chip(s.name, site == s.name) { site = (site == s.name ? "" : s.name) } }
                                }
                            }
                        }
                    }
                    VStack(alignment: .leading, spacing: 10) {
                        lab(T("Was"))
                        TextField(T("z. B. Grundreinigung"), text: $what).fieldStyle()
                        TextField(T("Notiz (optional)"), text: $note, axis: .vertical).lineLimit(2...4).fieldStyle()
                    }
                    if let error { Text(error).font(Typo.small.weight(.semibold)).foregroundStyle(Palette.danger) }
                    Button { save() } label: {
                        Group { if busy { ProgressView().tint(.white) } else { Text(T("Einplanen")) } }
                            .font(.system(size: 19, weight: .heavy)).foregroundStyle(.white)
                            .frame(maxWidth: .infinity, minHeight: 58)
                            .background(canSave ? Palette.live : Palette.faint.opacity(0.55), in: Capsule())
                    }
                    .buttonStyle(PressStyle()).disabled(!canSave || busy)
                }
                .padding(.horizontal, Metrics.pagePadding).padding(.top, 20).padding(.bottom, 32)
            }
            .pageBackground()
            .scrollDismissesKeyboard(.interactively)
            .onAppear { if who.isEmpty { who = members.first(where: { $0.email.lowercased() != state.me?.email.lowercased() })?.email ?? members.first?.email ?? "" } }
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
