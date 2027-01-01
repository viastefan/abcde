import SwiftUI

// Was man sagt, groß auf leerer Fläche, mit markierten Angaben (Stefan, 01.01.2027, 13:52: „ein leeres Feld und nur die Sprache mit diesen
// markierten Dingern … am Ende immer draufklicken und manuell ändern"). Erkannt wird nur auf dem Gerät, aus Team, Objekten und Uhrzeiten.

struct SpokenMark: Identifiable, Equatable {
    enum Kind: Equatable { case person(name: String, email: String), day(Date), time(String, String?), site(String) }
    let kind: Kind
    let range: Range<String.Index>
    let text: String
    var id: String { text + "\(range.lowerBound)" }
}

enum SpokenRead {
    /// Alle Angaben im Satz, von links nach rechts, ohne Überschneidung.
    static func marks(_ s: String, people: [(name: String, email: String)], sites: [String], now: Date = Date()) -> [SpokenMark] {
        var out: [SpokenMark] = []
        func add(_ r: Range<String.Index>, _ k: SpokenMark.Kind) {
            guard !out.contains(where: { $0.range.overlaps(r) }) else { return }
            out.append(SpokenMark(kind: k, range: r, text: String(s[r])))
        }
        func find(_ word: String) -> Range<String.Index>? {
            guard word.count > 1 else { return nil }
            let p = #"(?<![\p{L}\d])"# + NSRegularExpression.escapedPattern(for: word) + #"s?(?![\p{L}\d])"#
            return s.range(of: p, options: [.regularExpression, .caseInsensitive])
        }
        // Lange Namen zuerst, sonst gewinnt „Büro" vor „Büro am Stadtpark".
        for n in sites.sorted(by: { $0.count > $1.count }) { if let r = find(n) { add(r, .site(n)) } }
        for p in people {
            if let r = find(p.name) { add(r, .person(name: p.name, email: p.email)) }
        }
        for p in people {
            let first = p.name.split(separator: " ").first.map(String.init) ?? p.name
            // Gibt es den Vornamen zweimal, markieren wir ihn, aber die Wahl trifft der Mensch.
            if first.count > 2, let r = find(first) { add(r, .person(name: p.name, email: p.email)) }
        }
        // Uhrzeiten
        let h = #"(\d{1,2})(?:[:.](\d{2}))?"#
        for (p, span) in [(#"(?<![\d.:])"# + h + #"(?: Uhr)?\s*(?:–|-|bis|to|do|до)\s*"# + h + #"(?:\s*(?:Uhr|o'clock|pm|am)(?!\p{L}))?"#, true), (#"(?<![\d.:])"# + h + #"\s*(?:Uhr|o'clock|pm|am)(?!\p{L})(?: (\d{2})(?!\d))?"#, false), (#"(?<![\d.:])(\d{1,2}):(\d{2})(?![\d:])"#, false)] {
            guard let re = try? NSRegularExpression(pattern: p, options: [.caseInsensitive]) else { continue }
            for m in re.matches(in: s, range: NSRange(s.startIndex..., in: s)) {
                guard let r = Range(m.range, in: s) else { continue }
                func g(_ i: Int) -> Int? { i < m.numberOfRanges ? Range(m.range(at: i), in: s).flatMap { Int(s[$0]) } : nil }
                let pm = s[r].lowercased().hasSuffix("pm")
                func clock(_ hour: Int?, _ min: Int?) -> String? { hour.flatMap { x in let v = pm && x < 12 ? x + 12 : x; return v < 24 && (min ?? 0) < 60 ? String(format: "%02d:%02d", v, min ?? 0) : nil } }
                guard let a = clock(g(1), g(2) ?? (span ? nil : g(3))) else { continue }
                if span { guard let b = clock(g(3), g(4)) else { continue }; add(r, .time(a, b)) } else { add(r, .time(a, nil)) }
            }
        }
        // Tage
        let cal = Calendar.current, today = cal.startOfDay(for: now)
        func plus(_ n: Int) -> Date { cal.date(byAdding: .day, value: n, to: today) ?? today }
        for (w, n) in [("übermorgen", 2), ("heute", 0), ("morgen", 1), ("today", 0), ("tomorrow", 1), ("dzisiaj", 0), ("dziś", 0), ("jutro", 1), ("сегодня", 0), ("завтра", 1)] {
            // „morgen früh" meint den Tag, „am Morgen" nicht.
            if let r = find(w), !(w == "morgen" && s[..<r.lowerBound].lowercased().hasSuffix("am ")) { add(r, .day(plus(n))) }
        }
        let week = [["sonntag", "sunday", "niedziela", "воскресенье"], ["montag", "monday", "poniedziałek", "понедельник"], ["dienstag", "tuesday", "wtorek", "вторник"], ["mittwoch", "wednesday", "środa", "среда"],
                    ["donnerstag", "thursday", "czwartek", "четверг"], ["freitag", "friday", "piątek", "пятница"], ["samstag", "saturday", "sobota", "суббота"]]
        for (i, names) in week.enumerated() {
            for w in names { if let r = find(w) { let d = (i + 1 - cal.component(.weekday, from: today) + 7) % 7; add(r, .day(plus(d == 0 ? 7 : d))) } }
        }
        let months = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"]
        if let re = try? NSRegularExpression(pattern: #"(?<!\d)(\d{1,2})\.\s?(?:("# + months.joined(separator: "|") + #")(?!\p{L})|(\d{1,2})\.(?!\d))"#, options: [.caseInsensitive]) {
            for m in re.matches(in: s, range: NSRange(s.startIndex..., in: s)) {
                guard let r = Range(m.range, in: s), let d = Range(m.range(at: 1), in: s).flatMap({ Int(s[$0]) }) else { continue }
                let mo = Range(m.range(at: 2), in: s).flatMap { months.firstIndex(of: s[$0].lowercased()) }.map { $0 + 1 } ?? Range(m.range(at: 3), in: s).flatMap { Int(s[$0]) }
                guard let mo, (1...12).contains(mo), (1...31).contains(d) else { continue }
                var c = cal.dateComponents([.year], from: today); c.month = mo; c.day = d
                guard var day = cal.date(from: c) else { continue }
                if day < today { c.year = (c.year ?? 0) + 1; day = cal.date(from: c) ?? day }
                add(r, .day(day))
            }
        }
        return out.sorted { $0.range.lowerBound < $1.range.lowerBound }
    }

    /// So steht ein Tag im Satz, damit ihn Nello und die Markierung wieder verstehen.
    static func say(_ d: Date) -> String {
        let cal = Calendar.current
        if cal.isDateInToday(d) { return T("heute") }
        if cal.isDateInTomorrow(d) { return T("morgen") }
        let f = DateFormatter(); f.locale = Locale(identifier: "de_DE"); f.dateFormat = "d. MMMM"
        return f.string(from: d)
    }
}

/// Der Satz: Wörter fließen von links, Angaben stehen als Kapseln darin. Ein Tipp auf eine Kapsel ändert sie, ein Tipp auf ein Wort den Satz.
struct SpokenSentence: View {
    let text: String
    let marks: [SpokenMark]
    var size: CGFloat = 32
    var quiet = false
    var pick: (SpokenMark) -> Void = { _ in }
    var edit: () -> Void = {}

    private struct Bit: Identifiable { let id: Int; let word: String; let mark: SpokenMark? }
    private var bits: [Bit] {
        var out: [Bit] = [], at = text.startIndex
        func words(_ part: Substring) { for w in part.split(whereSeparator: \.isWhitespace) { out.append(Bit(id: out.count, word: String(w), mark: nil)) } }
        for m in marks where m.range.lowerBound >= at && m.range.upperBound <= text.endIndex {
            words(text[at..<m.range.lowerBound])
            out.append(Bit(id: out.count, word: m.text, mark: m))
            at = m.range.upperBound
        }
        words(text[at...])
        return out
    }

    var body: some View {
        WordFlow(gap: size * 0.24, line: size * 0.22) {
            ForEach(bits) { b in
                Group {
                    if let m = b.mark { chip(m) }
                    else { Text(b.word).foregroundStyle(quiet ? Palette.soft : Palette.ink).padding(.vertical, size * 0.1).contentShape(Rectangle()).onTapGesture(perform: edit) }
                }
                .font(.fixed(size, .semibold)).tracking(-size * 0.03).lineLimit(1).minimumScaleFactor(0.6)
                .transition(.opacity.combined(with: .offset(y: 8)).combined(with: .scale(scale: 0.96)))
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .animation(.spring(response: 0.38, dampingFraction: 0.82), value: text)
        .accessibilityElement(children: .contain).accessibilityLabel(text)
    }

    private func chip(_ m: SpokenMark) -> some View {
        Button { Haptics.select(); pick(m) } label: {
            HStack(spacing: size * 0.18) {
                if case .person(let name, let email) = m.kind {
                    Avatar(name: name, size: size * 1.02, email: email, opens: false, live: false).padding(2).background(.white, in: Circle())
                }
                Text(m.text).foregroundStyle(Palette.calm)
            }
            .padding(.leading, { if case .person = m.kind { return size * 0.16 } else { return size * 0.3 } }()).padding(.trailing, size * 0.3).padding(.vertical, size * 0.1)
            .background(Palette.calm.opacity(0.14), in: RoundedRectangle(cornerRadius: size * 0.38, style: .continuous))
        }
        .buttonStyle(PressStyle()).accessibilityHint(T("Ändern"))
    }
}

/// Zeilenumbruch für Wörter und Kapseln, alles auf einer Mittellinie.
struct WordFlow: Layout {
    var gap: CGFloat
    var line: CGFloat
    private func rows(_ width: CGFloat, _ views: Subviews) -> [(items: [(Int, CGSize)], height: CGFloat)] {
        var out: [(items: [(Int, CGSize)], height: CGFloat)] = [], x: CGFloat = 0
        for i in views.indices {
            let free = views[i].sizeThatFits(.unspecified), s = free.width > width ? views[i].sizeThatFits(ProposedViewSize(width: width, height: nil)) : free
            if out.isEmpty || x + s.width > width { out.append((items: [], height: 0)); x = 0 }
            out[out.count - 1].items.append((i, s)); out[out.count - 1].height = max(out[out.count - 1].height, s.height)
            x += s.width + gap
        }
        return out
    }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let w = proposal.width ?? 320, r = rows(w, subviews)
        return CGSize(width: w, height: r.reduce(0) { $0 + $1.height } + line * CGFloat(max(0, r.count - 1)))
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = b.minY
        for row in rows(b.width, subviews) {
            var x = b.minX
            for (i, s) in row.items {
                subviews[i].place(at: CGPoint(x: x, y: y + (row.height - s.height) / 2), proposal: ProposedViewSize(s))
                x += s.width + gap
            }
            y += row.height + line
        }
    }
}

/// Eine Angabe von Hand ändern: Person, Tag, Uhrzeit oder Objekt. Zurück kommt der Text, der im Satz stehen soll.
struct MarkPickSheet: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.dismiss) private var dismiss
    let mark: SpokenMark
    let people: [(name: String, email: String)]
    let done: (String) -> Void
    @State private var day = Date()
    @State private var from = Date()
    @State private var to = Date()
    @State private var span = true

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(title).sheetTitle()
                switch mark.kind {
                case .person(_, let email): list(people.map { p in (p.email, p.name) }, on: email) { AnyView(Avatar(name: $0.1, size: 44, email: $0.0, opens: false, live: false)) } take: { use(unique($0.1)) }
                case .site(let name): list(state.sites.map { ($0.name, $0.name) }, on: name) { AnyView(SitePhotoBadge(name: $0.1, size: 44)) } take: { use($0.1) }
                case .day:
                    DatePicker("", selection: $day, in: Calendar.current.startOfDay(for: Date())..., displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.calm)
                    PrimaryButton(title: T("Übernehmen"), solid: true) { use(SpokenRead.say(day)) }
                case .time:
                    HStack(spacing: 10) {
                        wheel(T("Von"), $from)
                        if span { wheel(T("Bis"), $to) }
                    }
                    if !span { QuietButton(title: T("Ende dazu")) { Haptics.tap(); to = from.addingTimeInterval(7200); withAnimation(.schifta) { span = true } } }
                    PrimaryButton(title: T("Übernehmen"), solid: true) { use(span ? T("%@ bis %@ Uhr", Fmt.time(from), Fmt.time(to)) : T("%@ Uhr", Fmt.time(from))) }
                }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 24).padding(.bottom, 22)
        }
        .sheetGround().fittedSheet()
        .onAppear {
            if case .day(let d) = mark.kind { day = max(d, Calendar.current.startOfDay(for: Date())) }
            if case .time(let a, let b) = mark.kind { from = at(a); span = b != nil; to = b.map(at) ?? at(a).addingTimeInterval(7200) }
        }
    }
    private var title: String {
        switch mark.kind { case .person: return T("Wer?"); case .site: return T("Welches Objekt?"); case .day: return T("Welcher Tag?"); case .time: return T("Welche Uhrzeit?") }
    }
    private func at(_ hm: String) -> Date { let m = ShiftCard.minutes(hm) ?? 480; return Calendar.current.date(bySettingHour: m / 60, minute: m % 60, second: 0, of: Date()) ?? Date() }
    /// Der Vorname genügt, solange ihn nur eine Person trägt.
    private func unique(_ name: String) -> String {
        let first = name.split(separator: " ").first.map(String.init) ?? name
        return people.filter { $0.name.split(separator: " ").first.map(String.init) == first }.count == 1 ? first : name
    }
    private func use(_ t: String) { Haptics.notify(.success); done(t); dismiss() }
    private func wheel(_ label: String, _ d: Binding<Date>) -> some View {
        VStack(spacing: 0) {
            Text(label).font(Typo.small).foregroundStyle(Palette.soft).padding(.top, 12)
            DatePicker("", selection: d, displayedComponents: .hourAndMinute).datePickerStyle(.wheel).labelsHidden().environment(\.locale, Locale(identifier: "de_DE")).frame(maxWidth: .infinity).frame(height: 150).clipped()
        }
        .background(Palette.fill, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }
    private func list(_ rows: [(String, String)], on: String, face: @escaping ((String, String)) -> AnyView, take: @escaping ((String, String)) -> Void) -> some View {
        VStack(spacing: 2) {
            ForEach(rows, id: \.0) { r in
                Button { take(r) } label: {
                    HStack(spacing: 13) {
                        face(r)
                        Text(Who.shown(r.1, r.0)).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.8)
                        Spacer(minLength: 0)
                        if r.0.lowercased() == on.lowercased() { Image(systemName: "checkmark").font(.mark(16, .bold)).foregroundStyle(Palette.calm) }
                    }
                    .padding(.horizontal, 12).frame(minHeight: 60).background(r.0.lowercased() == on.lowercased() ? Palette.picked : .clear, in: RoundedRectangle(cornerRadius: 20, style: .continuous)).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
        }
    }
}

/// Den ganzen Satz umschreiben.
struct SpokenEditSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State var text: String
    let done: (String) -> Void
    @FocusState private var focus: Bool
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text(T("Satz ändern")).sheetTitle()
                TextField("", text: $text, axis: .vertical).lineLimit(2...6).focused($focus).fieldStyle()
                PrimaryButton(title: T("Übernehmen"), isEnabled: !text.trimmingCharacters(in: .whitespaces).isEmpty, solid: true) { Haptics.notify(.success); done(text.trimmingCharacters(in: .whitespacesAndNewlines)); dismiss() }
            }
            .padding(.horizontal, Metrics.pagePadding).padding(.top, 24).padding(.bottom, 22)
        }
        .sheetGround().fittedSheet().onAppear { focus = true }
    }
}

/// Die Welle unten: Nellos Farben, ruhig, solange niemand spricht, und höher mit der Stimme.
struct NelloWave: View {
    var level: Double
    var busy = false
    @Environment(\.accessibilityReduceMotion) private var still
    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 40, paused: still)) { c in
            let t = still ? 0 : c.date.timeIntervalSinceReferenceDate
            let a = Float(0.5 + 0.18 * sin(t * 0.5)), b = Float(0.45 + 0.2 * cos(t * 0.4))
            let pts: [SIMD2<Float>] = [SIMD2(0, 0), SIMD2(a, 0), SIMD2(1, 0), SIMD2(0, 1), SIMD2(b, 1), SIMD2(1, 1)]
            GeometryReader { g in
                ZStack {
                    wave(g.size, t * (busy ? 1.7 : 0.8), 0.30, 1.0).fill(LinearGradient(colors: [Color(hex: 0xBFDDF8), Color(hex: 0x7DB9F7)], startPoint: .leading, endPoint: .trailing)).opacity(0.75)
                    wave(g.size, t * (busy ? 1.3 : 0.6) + 1.7, 0.40, 1.3)
                        .fill(MeshGradient(width: 3, height: 2, points: pts,
                                           colors: [Color(hex: 0x74B7FA), Color(hex: 0x5AA2F6), Color(hex: 0x1F4FC9), Color(hex: 0xD9E9FA), Color(hex: 0xA9C4F5), Color(hex: 0xC9D2F7)]))
                }
            }
        }
        .accessibilityHidden(true)
    }
    private func wave(_ s: CGSize, _ t: Double, _ top: Double, _ k: Double) -> Path {
        let amp = s.height * (0.055 + 0.20 * min(1, level)), base = s.height * (top - 0.16 * min(1, level))
        var p = Path()
        p.move(to: CGPoint(x: 0, y: s.height))
        for i in 0...48 {
            let u = Double(i) / 48
            let y = base + amp * (sin(u * .pi * 1.6 * k + t) + 0.45 * sin(u * .pi * 3.1 + t * 1.6))
            p.addLine(to: CGPoint(x: u * s.width, y: y))
        }
        p.addLine(to: CGPoint(x: s.width, y: s.height)); p.closeSubpath()
        return p
    }
}
