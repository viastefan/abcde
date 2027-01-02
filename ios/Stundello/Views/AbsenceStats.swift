import SwiftUI

// MARK: - Abwesenheiten: was gerade läuft und die Statistik dazu
//
// Stefan, 02.01.2027: „Krank oben auch eine geile Statistik, solche Punkt-Statistiken öfter nutzen" und „genehmigte und laufende Urlaube
// live anzeigen". Alles hier rechnet aus den Einträgen, die die Seite schon geladen hat: in der Mitarbeitersicht sind das nur die eigenen,
// die Übersicht des Teams gibt es nur in der Leitungssicht. Krankheit geht nie an Nello oder ein Sprachmodell.

/// Rechnen mit Tagen als „YYYY-MM-DD": so vergleicht es sich ohne Zeitzonen.
enum DayKeys {
    static var today: String { Fmt.dayKey(Date()) }
    static func plus(_ key: String, _ n: Int) -> String {
        guard let d = Fmt.date(fromDayKey: key), let x = Calendar.current.date(byAdding: .day, value: n, to: d) else { return key }
        return Fmt.dayKey(x)
    }
    /// Alle Tage von a bis b, beide dabei. Höchstens `cap`, damit ein falsches Datum nichts aufhängt.
    static func span(_ a: String, _ b: String, cap: Int = 400) -> [String] {
        var out: [String] = []
        var k = a
        while k <= b, out.count < cap {
            out.append(k)
            let n = plus(k, 1)
            if n == k { break }
            k = n
        }
        return out
    }
    static func count(_ a: String, _ b: String) -> Int { span(a, b).count }
    static func short(_ key: String) -> String { Fmt.date(fromDayKey: key).map { Fmt.dayMonth($0) } ?? key }
    static func weekday(_ key: String) -> String { Fmt.date(fromDayKey: key).map { Fmt.dayShort($0) } ?? key }
}

extension AbsenceEntry {
    /// Zählt: genehmigt, und eine Krankmeldung schon ab dem Melden (sie gilt, bis jemand sie ablehnt).
    var counts: Bool { status == "genehmigt" || (kind == "krank" && status != "abgelehnt") }
    func covers(_ day: String) -> Bool { from <= day && to >= day }
}

// MARK: - Was gerade läuft (die eigene Abwesenheit)

/// Ganz oben, wenn heute etwas läuft oder ein genehmigter Urlaub bevorsteht: seit wann, bis wann, wie viele Tage noch, und jeder Tag als
/// Strich (vorbei, heute, kommt noch).
struct AbsenceLiveCard: View {
    /// Nur die eigenen Einträge.
    let entries: [AbsenceEntry]
    var left: Double? = nil

    private var today: String { DayKeys.today }
    private var running: AbsenceEntry? { entries.filter { $0.counts && $0.covers(today) }.sorted { $0.to > $1.to }.first }
    private var next: AbsenceEntry? { entries.filter { $0.status == "genehmigt" && $0.from > today }.sorted { $0.from < $1.from }.first }

    var body: some View {
        if let a = running { card(a, live: true) } else if let a = next { card(a, live: false) }
    }

    private func card(_ a: AbsenceEntry, live: Bool) -> some View {
        let days = DayKeys.span(a.from, a.to, cap: 120), rest = days.filter { $0 > today }.count, until = DayKeys.count(today, a.from) - 1
        let sick = a.kind == "krank", tone: Color = sick ? Spark.pink : a.kind == "urlaub" ? Palette.calm : Spark.amber
        let title = live ? (sick ? T("Ich bin krank gemeldet") : a.kind == "urlaub" ? T("Ich habe heute Urlaub") : T("Ich bin heute abwesend")) : (a.kind == "urlaub" ? T("Nächster Urlaub") : T("Nächste Abwesenheit"))
        let big = live ? (rest == 0 ? T("Letzter Tag") : rest == 1 ? T("Noch 1 Tag") : T("Noch %d Tage", rest)) : (until <= 1 ? T("Ab morgen") : T("In %d Tagen", until))
        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 7) {
                        if live { Circle().fill(tone).frame(width: 8, height: 8) }
                        Text(title).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                    }
                    Text(big).font(.fixed(34, .heavy)).tracking(-1).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7).contentTransition(.numericText())
                    Text(a.from == a.to ? DayKeys.weekday(a.from) : T("%@ bis %@", DayKeys.weekday(a.from), DayKeys.weekday(a.to))).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 0)
                Image((AbsenceKindPick(rawValue: a.kind) ?? .sonstiges).image).resizable().scaledToFit().frame(width: 44, height: 44).accessibilityHidden(true)
            }
            if days.count > 1, days.count <= 60 {
                // Jeder Tag ein Strich: vorbei in Tinte, heute kräftig, was noch kommt hell.
                DotRow(tones: days.map { $0 < today ? Palette.ink.opacity(0.78) : $0 == today ? tone : tone.opacity(0.32) }, height: 26)
            }
            HStack(spacing: 8) {
                Text(T("Wieder da am %@", DayKeys.weekday(DayKeys.plus(a.to, 1)))).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                if a.kind == "urlaub", let left { Text(T("%@ Tage übrig", AbsencesView.num(left))).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize() }
            }
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Krank: Statistik des Jahres

/// Die eigenen Krankheitstage: die Zahl dieses Jahres groß, die letzten zwölf Monate als Spalten aus Punkten (so steht auch im Januar
/// etwas da), darunter die letzte Fehlzeit oder dass gerade eine läuft. Gebaut wie das Urlaubskonto darüber.
struct SickStatCard: View {
    /// Nur die eigenen Einträge.
    let entries: [AbsenceEntry]

    private var year: String { String(Calendar.current.component(.year, from: Date())) }
    private var today: String { DayKeys.today }
    private var sick: [AbsenceEntry] { entries.filter { $0.kind == "krank" && $0.status != "abgelehnt" }.sorted { $0.from > $1.from } }
    /// Die letzten zwölf Monate als „YYYY-MM", der jetzige zuletzt.
    private var months: [String] {
        let cal = Calendar.current, now = Date()
        return (0..<12).reversed().compactMap { back in
            cal.date(byAdding: .month, value: -back, to: now).map { String(Fmt.dayKey($0).prefix(7)) }
        }
    }
    /// Jeder kranke Tag der letzten zwölf Monate bis heute, einmal.
    private var days: Set<String> {
        var out = Set<String>()
        guard let first = months.first else { return out }
        for a in sick { for d in DayKeys.span(max(a.from, first + "-01"), min(a.to, today), cap: 400) { out.insert(d) } }
        return out
    }
    private var thisYear: Int { days.filter { $0.hasPrefix(year) }.count }
    private var spells: Int { sick.filter { $0.to >= year + "-01-01" && $0.from <= today }.count }
    private var running: AbsenceEntry? { sick.first { $0.covers(today) } }
    private var last: AbsenceEntry? { sick.first { $0.to < today } }

    private var columns: [DotColumns.Column] {
        let all = days, names = Calendar.current.veryShortStandaloneMonthSymbols
        return months.enumerated().map { i, key in
            let n = all.filter { $0.hasPrefix(key) }.count
            let m = Int(key.suffix(2)) ?? 1
            return DotColumns.Column(id: key, label: names.count == 12 && (1...12).contains(m) ? names[m - 1] : "\(m)", value: Double(n), tone: i == 11 ? Spark.pink : Spark.pink.opacity(0.7))
        }
    }

    var body: some View {
        let n = thisYear, twelve = days.count
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(T("Krank %@", year)).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    HStack(alignment: .firstTextBaseline, spacing: 8) {
                        Text("\(n)").font(.fixed(40, .heavy)).tracking(-1.2).foregroundStyle(Palette.ink).contentTransition(.numericText())
                        Text(n == 1 ? T("Tag") : T("Tage")).font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                        if spells > 1 { Text(T("in %d Fehlzeiten", spells)).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.8) }
                    }
                }
                Spacer(minLength: 0)
                Image("i3d-krank").resizable().scaledToFit().frame(width: 38, height: 38).accessibilityHidden(true)
            }
            if twelve > 0 {
                DotColumns(columns: columns, most: 5, dot: 9)
                if twelve != n { Text(twelve == 1 ? T("1 Tag in den letzten zwölf Monaten") : T("%d Tage in den letzten zwölf Monaten", twelve)).font(.pt(14, .medium)).foregroundStyle(Palette.soft) }
            }
            Text(line).font(.pt(15, .medium)).foregroundStyle(running != nil ? Palette.ink : Palette.soft).fixedSize(horizontal: false, vertical: true)
        }
        .padding(20).frame(maxWidth: .infinity, alignment: .leading).cardGround(26).environment(\.onCard, true)
        .accessibilityElement(children: .combine)
    }

    private var line: String {
        if let a = running { return a.to == today ? T("Läuft gerade, heute ist der letzte Tag.") : T("Läuft gerade, bis %@.", DayKeys.weekday(a.to)) }
        if let a = last {
            let span = a.from == a.to ? DayKeys.short(a.from) : T("%@ bis %@", DayKeys.short(a.from), DayKeys.short(a.to))
            return T("Zuletzt %@.", span)
        }
        return T("Noch keine Fehlzeit eingetragen.")
    }
}

// MARK: - Team: wer fehlt heute und diese Woche (nur Leitung)

/// Für die Leitung: wie viele heute fehlen, die nächsten sieben Tage als Spalten aus Punkten (je Person ein Punkt) und darunter, wer es
/// heute ist und bis wann. In der Mitarbeitersicht gibt es diese Karte nicht.
struct TeamAwayCard: View {
    @EnvironmentObject private var state: AppState
    /// Alle Einträge der Firma, wie die Leitung sie lädt.
    let items: [AbsenceEntry]
    /// Nach einer Änderung im Eintrag lädt die Seite neu.
    var reload: () async -> Void = {}

    private var today: String { DayKeys.today }
    private func away(_ day: String) -> [AbsenceEntry] {
        var seen = Set<String>(), out: [AbsenceEntry] = []
        for a in items where a.counts && a.covers(day) {
            let who = (a.userEmail ?? "").lowercased()
            if seen.insert(who).inserted { out.append(a) }
        }
        return out
    }
    private var week: [String] { (0..<7).map { DayKeys.plus(today, $0) } }

    var body: some View {
        let now = away(today), counts = week.map { away($0).count }
        DayCard(line: T("Heute"), number: "\(now.count)", word: now.count == 1 ? T("fehlt") : T("fehlen"), icon: "team") {
            if counts.contains(where: { $0 > 0 }) {
                DotColumns(columns: week.enumerated().map { i, d in
                    DotColumns.Column(id: d, label: Fmt.date(fromDayKey: d).map { Fmt.weekdayShort($0) } ?? "", value: Double(counts[i]), tone: i == 0 ? Palette.calm : Palette.calm.opacity(0.6), top: counts[i] > 0 ? "\(counts[i])" : nil)
                }, most: max(3, min(6, counts.max() ?? 3)), dot: 11)
                .padding(.bottom, 4)
            }
            // Wer heute fehlt, mit dem Weg zum Eintrag. Fehlt niemand, sagt das schon die große Null.
            if !now.isEmpty {
                VStack(spacing: 0) {
                    ForEach(now) { a in
                        NavigationLink { AbsenceDetail(item: a) { await reload() } } label: { row(a) }.buttonStyle(PressStyle())
                    }
                }
                .padding(.vertical, 4).dayWell()
            }
        }
    }

    private func row(_ a: AbsenceEntry) -> some View {
        HStack(spacing: 12) {
            Avatar(name: a.userName ?? "", size: 40, email: a.userEmail, live: false)
            VStack(alignment: .leading, spacing: 1) {
                Text(state.shownName(a.userName ?? "", a.userEmail)).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).lineLimit(1)
                Text(AbsencesView.kindLabel(a.kind) + ", " + (a.to == today ? T("bis heute") : T("bis %@", DayKeys.weekday(a.to)))).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
            }
            Spacer(minLength: 6)
            Text(T("zurück %@", DayKeys.short(DayKeys.plus(a.to, 1)))).font(.pt(14, .medium)).foregroundStyle(Palette.soft).lineLimit(1).fixedSize()
        }
        .padding(.leading, 10).padding(.trailing, 14).padding(.vertical, 8).contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}
