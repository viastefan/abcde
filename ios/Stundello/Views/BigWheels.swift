import SwiftUI

// Große Schrift statt kleiner Räder (Stefan, 28.12.2026, 17:16 und 31.12.2026, 13:33: Geburtsdatum und Land „in dem neuen Design").
// `BigWheel` dreht große Wörter auf einem Bogen, `BirthSheet` ist das Geburtsdatum, `CountrySheet` jedes Land der Welt,
// `RegionWheel` Land und Bundesland für die Firma. Die Mitte ist scharf, alles andere tritt zurück.

/// Stand des Rades in Punkten. Eigene Klasse, damit beim Drehen nur der Zeiger neu zeichnet und nicht jede Zeile.
@Observable final class WheelNeedle { var at: CGFloat = 0 }

/// Hält immer genau auf einem Eintrag.
private struct StepSnap: ScrollTargetBehavior {
    let step: CGFloat
    let axis: Axis
    func updateTarget(_ target: inout ScrollTarget, context: TargetContext) {
        if axis == .vertical { target.rect.origin.y = (target.rect.origin.y / step).rounded() * step }
        else { target.rect.origin.x = (target.rect.origin.x / step).rounded() * step }
    }
}

/// Verbindet Rad und Auswahl über die Strecke in Punkten: Eintrag Nummer n steht genau bei n mal `step`. Über Kennungen (`scrollPosition(id:)`)
/// stand das Rad beim Öffnen drei Zeilen daneben, weil iOS den Rand oben doppelt abzog (Bild vom 31.12.2026).
private struct WheelDrive<ID: Hashable>: ViewModifier {
    let ids: [ID]
    let step: CGFloat
    let axis: Axis
    @Binding var at: ID
    let needle: WheelNeedle
    @State private var spot = ScrollPosition(edge: .top)
    /// Der Finger dreht oder das Rad läuft davon noch aus: dann bestimmt das Rad die Auswahl, sonst umgekehrt.
    @State private var hand = false

    private var goal: CGFloat { CGFloat(ids.firstIndex(of: at) ?? 0) * step }
    private func jump() { if axis == .vertical { spot.scrollTo(y: goal) } else { spot.scrollTo(x: goal) } }

    func body(content: Content) -> some View {
        content
            .scrollPosition($spot)
            .scrollTargetBehavior(StepSnap(step: step, axis: axis))
            .onScrollPhaseChange { _, now in hand = now == .tracking || now == .interacting || now == .decelerating }
            .onScrollGeometryChange(for: CGFloat.self) { g in axis == .vertical ? g.contentOffset.y + g.contentInsets.top : g.contentOffset.x + g.contentInsets.leading } action: { _, v in
                needle.at = v
                guard hand, !ids.isEmpty else { return }
                let id = ids[min(max(Int((v / step).rounded()), 0), ids.count - 1)]
                if id != at { at = id }
            }
            .onAppear { jump() }
            .task {
                // Falls die Fläche beim ersten Mal noch keine Größe hatte: nachstellen, bis es stimmt.
                for _ in 0..<8 {
                    try? await Task.sleep(for: .milliseconds(40))
                    if hand || abs(needle.at - goal) < 0.5 { return }
                    jump()
                }
            }
            .onChange(of: at) { _, _ in if !hand { withAnimation(.snappy(duration: 0.38)) { jump() } } }
            .sensoryFeedback(.selection, trigger: at)
    }
}

struct BigWheel<ID: Hashable, Row: View>: View {
    let ids: [ID]
    @Binding var at: ID
    var rowHeight: CGFloat
    var height: CGFloat
    /// Wie weit die Nachbarn zurücktreten und sich neigen.
    var bow: CGFloat
    var tilt: Double
    /// Pfeil vor der Mitte; er neigt sich dorthin, wo es hingeht.
    var arrow: Bool
    var tap: ((ID) -> Void)?
    let say: (ID) -> String
    @ViewBuilder let row: (ID) -> Row

    /// Platz links, in den sich die Nachbarn zurückziehen; dort steht auch der Pfeil (oder Nello, siehe NelloEmpty).
    static var lead: CGFloat { 38 }
    var lead: CGFloat

    @State private var needle = WheelNeedle()
    @Environment(\.accessibilityReduceMotion) private var still
    @Environment(\.layoutDirection) private var direction

    init(ids: [ID], at: Binding<ID>, rowHeight: CGFloat = 64, height: CGFloat = 384, bow: CGFloat = 14, tilt: Double = 0, arrow: Bool = false, lead: CGFloat = BigWheel.lead,
         tap: ((ID) -> Void)? = nil, say: @escaping (ID) -> String, @ViewBuilder row: @escaping (ID) -> Row) {
        self.ids = ids; _at = at; self.rowHeight = rowHeight; self.height = height; self.bow = bow; self.tilt = tilt; self.arrow = arrow; self.lead = lead
        self.tap = tap; self.say = say; self.row = row
    }

    var body: some View {
        let high = height, step = rowHeight, turn = still ? 0 : tilt, back = direction == .rightToLeft ? -bow : bow, soft = !still
        ScrollView(.vertical) {
            LazyVStack(spacing: 0) {
                ForEach(ids, id: \.self) { id in
                    row(id)
                        .padding(.leading, lead)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .frame(height: step)
                        .contentShape(Rectangle())
                        .onTapGesture { at = id; tap?(id) }
                        .visualEffect { content, g in
                            let d = (g.frame(in: .named("rad")).midY - high / 2) / step
                            let far = min(abs(d), 4)
                            return content
                                .scaleEffect(1 - far * 0.07, anchor: .leading)
                                .rotationEffect(.degrees(Double(max(-3, min(3, d))) * turn), anchor: .leading)
                                .offset(x: -far * far * back * 0.32)
                                .blur(radius: soft ? max(0, far - 0.8) * 1.3 : 0)
                                .opacity(max(0, 1 - Double(far) * 0.34))
                        }
                }
            }
            .padding(.vertical, (high - step) / 2)
        }
        .scrollIndicators(.hidden)
        .modifier(WheelDrive(ids: ids, step: step, axis: .vertical, at: $at, needle: needle))
        .frame(height: high)
        // Oben und unten läuft es weich aus statt an einer Kante abzuschneiden.
        .mask { LinearGradient(stops: [.init(color: .clear, location: 0), .init(color: .black, location: 0.14), .init(color: .black, location: 0.86), .init(color: .clear, location: 1)], startPoint: .top, endPoint: .bottom) }
        .coordinateSpace(.named("rad"))
        .overlay(alignment: .leading) { if arrow { WheelArrow(needle: needle, step: step) } }
        .accessibilityElement(children: .ignore)
        .accessibilityValue(say(at))
        .accessibilityAdjustableAction { way in
            guard let i = ids.firstIndex(of: at) else { return }
            let n = way == .increment ? i + 1 : i - 1
            if ids.indices.contains(n) { at = ids[n] }
        }
    }
}

private struct WheelArrow: View {
    let needle: WheelNeedle
    let step: CGFloat
    var body: some View {
        let turns = needle.at / step
        Image(systemName: "arrow.right").font(.mark(20, .bold)).foregroundStyle(Palette.link)
            .flipsForRightToLeftLayoutDirection(true)
            .rotationEffect(.degrees(Double(turns - turns.rounded()) * 46))
            .accessibilityHidden(true)
    }
}

// MARK: - Geburtsdatum

/// Feld im Formular: zeigt das Datum in Worten und öffnet das große Blatt. `day` ist „1990-05-12" oder leer.
struct BirthField: View {
    @Binding var day: String
    /// Weiße Karte statt grauer Fläche (Seiten ohne eigenen Kasten).
    var card = false
    @State private var open = false

    var body: some View {
        WheelField(label: T("Geburtsdatum"), value: day.isEmpty ? T("Auswählen") : Say.day(day), empty: day.isEmpty, card: card) { open = true }
            .sheet(isPresented: $open) { BirthSheet(day: $day).presentationDetents([.height(588)]).presentationContentInteraction(.scrolls).schiftaSheet() }
    }
}

/// Zeile, die ein großes Rad öffnet.
struct WheelField: View {
    let label: String
    let value: String
    let empty: Bool
    var card = false
    let go: () -> Void
    var body: some View {
        Button { Haptics.tap(); go() } label: {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 1) {
                    Text(label).font(Typo.small).foregroundStyle(Palette.soft)
                    Text(value).font(Typo.strong).foregroundStyle(empty ? Palette.soft : Palette.ink).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 8)
                Image(systemName: "chevron.up.chevron.down").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
            }
            .padding(.horizontal, card ? 20 : 18).padding(.vertical, 8).frame(minHeight: 60)
            .modifier(FieldGround(card: card)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
    private struct FieldGround: ViewModifier {
        let card: Bool
        func body(content: Content) -> some View {
            if card { content.cardGround(22) } else { content.background(SoftFill(), in: RoundedRectangle(cornerRadius: 20, style: .continuous)) }
        }
    }
}

struct BirthSheet: View {
    @Binding var day: String
    @Environment(\.dismiss) private var dismiss
    private enum Part: Hashable { case day, month, year }

    @State private var d = 1
    @State private var m = 1
    @State private var y = 1996
    @State private var part: Part = .day
    /// Schon angesehen: solange etwas fehlt, führt die Taste zum nächsten Teil.
    @State private var seen: Set<Part> = []
    @State private var ready = false

    private static var thisYear: Int { Calendar.current.component(.year, from: Date()) }
    private static let locale = { Locale(identifier: L10n.shared.localeIdentifier) }
    /// Reihenfolge wie in der Sprache der App: Tag, Monat, Jahr oder Monat zuerst.
    private var order: [Part] {
        let f = DateFormatter.dateFormat(fromTemplate: "dMMMy", options: 0, locale: Self.locale()) ?? "d MMM y"
        let spots: [(Part, Character)] = [(.day, "d"), (.month, "M"), (.year, "y")]
        return spots.map { ($0.0, f.firstIndex(of: $0.1) ?? f.endIndex) }.sorted { $0.1 < $1.1 }.map(\.0)
    }
    private var months: [String] {
        let f = DateFormatter(); f.locale = Self.locale()
        return (f.shortStandaloneMonthSymbols ?? []).map { $0.replacingOccurrences(of: ".", with: "") }
    }
    private var daysInMonth: Int {
        let c = Calendar(identifier: .gregorian)
        return c.date(from: DateComponents(year: y, month: m)).flatMap { c.range(of: .day, in: .month, for: $0)?.count } ?? 31
    }
    private var key: String { String(format: "%04d-%02d-%02d", y, m, min(d, daysInMonth)) }
    private var age: Int? {
        guard let b = Fmt.date(fromDayKey: key), b <= Date() else { return nil }
        return Calendar.current.dateComponents([.year], from: b, to: Date()).year
    }
    private var missing: Part? { order.first { !seen.contains($0) } }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(T("Geburtsdatum")).sheetTitle()
            HStack(spacing: 0) {
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(order, id: \.self) { p in
                        Button { show(p) } label: {
                            Text(word(p)).font(.fixed(62, .heavy)).tracking(-2.4).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
                                .foregroundStyle(part == p ? Palette.ink : Palette.faint)
                                .contentTransition(.numericText())
                                .frame(maxWidth: .infinity, alignment: .leading).frame(height: 76).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle()).accessibilityLabel(name(p) + ", " + word(p)).accessibilityAddTraits(part == p ? .isSelected : [])
                    }
                    Text(age.map { $0 == 1 ? T("1 Jahr alt") : T("%d Jahre alt", $0) } ?? T("Liegt in der Zukunft"))
                        .font(.pt(17, .medium)).foregroundStyle(age == nil ? Palette.danger : Palette.soft).contentTransition(.numericText()).padding(.top, 10)
                }
                .animation(.snappy(duration: 0.25), value: key)
                .animation(.snappy(duration: 0.25), value: part)
                if ready { wheel.frame(width: 162).id(part).transition(.blurReplace) }
            }
            .frame(height: 372)
            Spacer(minLength: 0)
            BigButton(title: missing == nil ? T("Übernehmen") : T("Weiter"), busy: false) {
                if let next = missing { show(next) } else { day = key; Haptics.notify(.success); dismiss() }
            }
            .disabled(missing == nil && age == nil)
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
        .pageBackground()
        .onAppear(perform: start)
        .onChange(of: daysInMonth) { _, n in if d > n { d = n } }
    }

    @ViewBuilder private var wheel: some View {
        switch part {
        case .day: ring(Array(1...daysInMonth), $d) { "\($0)" }
        case .month: ring(Array(1...12), $m) { months.indices.contains($0 - 1) ? months[$0 - 1] : "\($0)" }
        case .year: ring(Array((Self.thisYear - 100)...Self.thisYear), $y) { String($0) }
        }
    }
    private func ring(_ ids: [Int], _ at: Binding<Int>, _ say: @escaping (Int) -> String) -> some View {
        BigWheel(ids: ids, at: at, rowHeight: 58, height: 372, bow: 12, tilt: 5, say: say) { i in
            Text(say(i)).font(.fixed(38, .heavy)).tracking(-1.2).monospacedDigit().foregroundStyle(Palette.link).lineLimit(1).minimumScaleFactor(0.6)
        }
        .accessibilityLabel(name(part))
    }

    private func word(_ p: Part) -> String {
        switch p {
        case .day: return "\(min(d, daysInMonth))"
        case .month: return months.indices.contains(m - 1) ? months[m - 1] : "\(m)"
        case .year: return String(y)
        }
    }
    private func name(_ p: Part) -> String { p == .day ? T("Tag") : p == .month ? T("Monat") : T("Jahr") }
    private func show(_ p: Part) { Haptics.select(); seen.insert(p); withAnimation(.snappy(duration: 0.35)) { part = p } }
    private func start() {
        guard !ready else { return }
        let bits = day.split(separator: "-").compactMap { Int($0) }
        if bits.count == 3 {
            y = min(max(bits[0], Self.thisYear - 100), Self.thisYear); m = min(max(bits[1], 1), 12); d = min(max(bits[2], 1), 31)
            seen = [.day, .month, .year]
        } else { y = Self.thisYear - 30 }
        part = order[0]; seen.insert(part); ready = true
    }
}

// MARK: - Land der Welt

enum WorldPlace {
    /// Alle Länder als Kürzel. Weg sind Kürzel ohne Bewohner und Sammelzeichen.
    static let codes: [String] = {
        let out: Set<String> = ["AC", "AQ", "BV", "CP", "CQ", "DG", "EA", "EU", "EZ", "GS", "HM", "IC", "IO", "QO", "TA", "TF", "UM", "UN", "XA", "XB", "XK", "ZZ"]
        let all = Locale.Region.isoRegions.map(\.identifier).filter { $0.count == 2 && $0.allSatisfy(\.isLetter) && !out.contains($0) }
        return Array(Set(all)) + ["XK"]
    }()
    static func name(_ code: String, _ locale: Locale = Locale(identifier: L10n.shared.localeIdentifier)) -> String { locale.localizedString(forRegionCode: code) ?? code }
    /// So steht es in den Unterlagen: immer deutsch.
    static func german(_ code: String) -> String { name(code, Locale(identifier: "de_DE")) }
    static func code(of text: String) -> String? {
        let t = text.trimmingCharacters(in: .whitespaces).lowercased()
        return t.isEmpty ? nil : codes.first { german($0).lowercased() == t || name($0).lowercased() == t }
    }
    static func flag(_ code: String) -> String { String(String.UnicodeScalarView(code.unicodeScalars.compactMap { UnicodeScalar(127_397 + $0.value) })) }
}

struct CountryField: View {
    let label: String
    /// Name des Landes auf Deutsch, wie er in den Unterlagen steht.
    @Binding var country: String
    @State private var open = false
    var body: some View {
        WheelField(label: label, value: country.isEmpty ? T("Auswählen") : WorldPlace.code(of: country).map { WorldPlace.name($0) } ?? country, empty: country.isEmpty) { open = true }
            .sheet(isPresented: $open) { CountrySheet(title: label, country: $country).presentationDetents([.large]).presentationContentInteraction(.scrolls).schiftaSheet() }
    }
}

struct CountrySheet: View {
    let title: String
    @Binding var country: String
    @Environment(\.dismiss) private var dismiss
    @State private var at = "DE"
    @State private var query = ""
    @State private var all: [(code: String, name: String)] = []

    private var found: [String] {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard !q.isEmpty else { return all.map(\.code) }
        let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive]
        let starts = all.filter { $0.name.range(of: q, options: options.union(.anchored)) != nil }
        return (starts + all.filter { a in a.name.range(of: q, options: options) != nil && !starts.contains { $0.code == a.code } }).map(\.code)
    }

    var body: some View {
        let list = found
        // Mit offener Tastatur blieb für das Rad kein Platz: Suchfeld und Taste rutschten aus dem Blatt. Jetzt richtet es sich nach dem Raum.
        GeometryReader { room in
        VStack(alignment: .leading, spacing: 14) {
            Text(title).sheetTitle()
            TextField(T("Land suchen"), text: $query).autocorrectionDisabled().submitLabel(.done).fieldStyle()
            Spacer(minLength: 0)
            if list.isEmpty {
                Text(T("Dieses Land steht nicht in der Liste.")).font(Typo.body).foregroundStyle(Palette.soft).frame(maxWidth: .infinity)
            } else if !all.isEmpty {
                BigWheel(ids: list, at: $at, rowHeight: 66, height: min(396, max(132, room.size.height - 262)), bow: 12, arrow: true, say: { WorldPlace.name($0) }) { c in
                    HStack(spacing: 14) {
                        RoundFlag(code: c, size: 42)
                        Text(WorldPlace.name(c)).font(.fixed(36, .heavy)).tracking(-1.1).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.45)
                    }
                    .padding(.trailing, 6)
                }
                .padding(.leading, -6).id(query).accessibilityLabel(title)
            }
            Spacer(minLength: 0)
            BigButton(title: list.isEmpty ? T("„%@“ so eintragen", query) : T("Übernehmen"), busy: false) {
                country = list.isEmpty ? query.trimmingCharacters(in: .whitespaces) : WorldPlace.german(at)
                Haptics.notify(.success); dismiss()
            }
        }
        .padding(.horizontal, Metrics.pagePadding).padding(.top, Metrics.gripSpace).padding(.bottom, 12)
        }
        .pageBackground()
        .onAppear {
            guard all.isEmpty else { return }
            at = WorldPlace.code(of: country) ?? "DE"
            all = WorldPlace.codes.map { ($0, WorldPlace.name($0)) }.sorted { $0.1.localizedCompare($1.1) == .orderedAscending }
        }
        .onChange(of: query) { _, _ in if let f = found.first, !found.contains(at) || !query.isEmpty { at = f } }
    }
}

/// Runde Flagge. Deutschland, Österreich und Schweiz flach gezeichnet, alle anderen aus der Schrift des Geräts.
struct RoundFlag: View {
    let code: String
    var size: CGFloat = 44
    var flat = false
    var body: some View {
        Group {
            if flat, let s = LandTones.of(code) { LandDisc(stripes: s) }
            else if flat, code == "CH" {
                Color(hex: 0xC8313D).overlay { ZStack { Rectangle().frame(width: size * 0.56, height: size * 0.18); Rectangle().frame(width: size * 0.18, height: size * 0.56) }.foregroundStyle(.white) }
            } else { Text(WorldPlace.flag(code)).font(.system(size: size * 1.62)).fixedSize() }
        }
        .frame(width: size, height: size).clipShape(Circle())
        .overlay { Circle().strokeBorder(.black.opacity(0.08), lineWidth: 1) }
        .accessibilityHidden(true)
    }
}

/// Streifen von oben nach unten.
private struct LandDisc: View {
    let stripes: [LandTones.Stripe]
    var body: some View {
        let sum = stripes.reduce(0) { $0 + $1.part }
        GeometryReader { g in
            VStack(spacing: 0) { ForEach(Array(stripes.enumerated()), id: \.offset) { _, s in s.color.frame(height: g.size.height * s.part / sum) } }
        }
    }
}

/// Landesfarben ohne Wappen, dazu die Hauptstadt.
enum LandTones {
    struct Stripe { let color: Color; let part: CGFloat }
    private static let ink: [Character: Color] = [
        "s": Color(hex: 0x1F1F1F), "r": Color(hex: 0xC8313D), "g": Color(hex: 0xF2C230), "w": Color(hex: 0xFAFAFA), "b": Color(hex: 0x2C6FC4),
        "h": Color(hex: 0x6FB4E8), "n": Color(hex: 0x2E8B57), "a": Color(hex: 0x9AA0A8),
    ]
    /// Ein Buchstabe je Streifen, doppelt heißt doppelt so breit.
    private static let map: [String: String] = [
        "DE": "srg", "AT": "rwr",
        "DE-BW": "sg", "DE-BY": "wh", "DE-BY-N": "wh", "DE-BY-A": "wh", "DE-BE": "rwwwr", "DE-BB": "rw", "DE-HB": "rwrwrwrw", "DE-HH": "wr", "DE-HE": "rw", "DE-MV": "bbbbwwwgwwwrrrr", "DE-NI": "srg", "DE-NW": "nwr",
        "DE-RP": "srg", "DE-SL": "srg", "DE-SN": "wn", "DE-ST": "gs", "DE-SH": "bwr", "DE-TH": "wr",
        "AT-1": "rg", "AT-2": "grw", "AT-3": "bg", "AT-4": "wr", "AT-5": "rw", "AT-6": "wn", "AT-7": "wr", "AT-8": "rw", "AT-9": "rw",
        "CH-AG": "sb", "CH-AI": "ws", "CH-AR": "ws", "CH-BE": "rs", "CH-BL": "wr", "CH-BS": "ws", "CH-FR": "sw", "CH-GE": "gr", "CH-GL": "rsw", "CH-GR": "awb", "CH-JU": "wr", "CH-LU": "bw",
        "CH-NE": "nwr", "CH-NW": "rw", "CH-OW": "rw", "CH-SG": "nw", "CH-SH": "ns", "CH-SO": "rw", "CH-SZ": "r", "CH-TG": "nw", "CH-TI": "rb", "CH-UR": "gs", "CH-VD": "wn", "CH-VS": "wr",
        "CH-ZG": "wbw", "CH-ZH": "bw",
    ]
    static func of(_ key: String) -> [Stripe]? {
        guard let s = map[key] else { return nil }
        var out: [(Character, CGFloat)] = []
        for c in s { if let l = out.last, l.0 == c { out[out.count - 1].1 += 1 } else { out.append((c, 1)) } }
        return out.map { Stripe(color: ink[$0.0] ?? .gray, part: $0.1) }
    }
    private static let capitals: [String: String] = [
        "DE-BW": "Stuttgart", "DE-BY": "München", "DE-BB": "Potsdam", "DE-HE": "Wiesbaden", "DE-MV": "Schwerin", "DE-NI": "Hannover", "DE-NW": "Düsseldorf", "DE-RP": "Mainz",
        "DE-SL": "Saarbrücken", "DE-SN": "Dresden", "DE-ST": "Magdeburg", "DE-SH": "Kiel", "DE-TH": "Erfurt",
        "AT-1": "Eisenstadt", "AT-2": "Klagenfurt", "AT-3": "St. Pölten", "AT-4": "Linz", "AT-5": "Salzburg", "AT-6": "Graz", "AT-7": "Innsbruck", "AT-8": "Bregenz",
        "CH-AG": "Aarau", "CH-AI": "Appenzell", "CH-AR": "Herisau", "CH-BE": "Bern", "CH-BL": "Liestal", "CH-BS": "Basel", "CH-FR": "Freiburg", "CH-GE": "Genf", "CH-GL": "Glarus", "CH-GR": "Chur",
        "CH-JU": "Delsberg", "CH-LU": "Luzern", "CH-NE": "Neuenburg", "CH-NW": "Stans", "CH-OW": "Sarnen", "CH-SG": "St. Gallen", "CH-SH": "Schaffhausen", "CH-SO": "Solothurn", "CH-SZ": "Schwyz",
        "CH-TG": "Frauenfeld", "CH-TI": "Bellinzona", "CH-UR": "Altdorf", "CH-VD": "Lausanne", "CH-VS": "Sitten", "CH-ZG": "Zug", "CH-ZH": "Zürich",
    ]
    /// Hauptstadt; wo Stadt und Land dasselbe sind, steht das statt desselben Namens noch einmal.
    @MainActor static func line(_ country: String, _ state: String, _ name: String) -> String {
        let key = country + "-" + state
        if ["DE-BE", "DE-HB", "DE-HH", "AT-9"].contains(key) { return T("Stadt und Land in einem") }
        if key == "DE-BY-N" { return T("Zum Beispiel Nürnberg, Fürth, Erlangen") }
        if key == "DE-BY-A" { return T("Mit dem Friedensfest am 8. August") }
        guard let c = capitals[key] else { return "" }
        return country == "CH" ? T("Hauptort %@", c) : T("Hauptstadt %@", c)
    }
}

// MARK: - Land und Bundesland der Firma

struct RegionLand: Identifiable, Equatable {
    struct State: Identifiable, Equatable { var id: String; var name: String }
    var id: String; var name: String; var word: String; var states: [State]
}

struct RegionWheel: View {
    let lands: [RegionLand]
    @Binding var country: String
    @Binding var region: String
    @State var choosing = false
    @State private var turning = ""

    private var land: RegionLand? { lands.first { $0.id == country } }
    private var place: RegionLand.State? { land?.states.first { $0.id == region } }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if choosing || land == nil { countries.transition(.blurReplace) }
            else if let land { chosen(land).transition(.blurReplace) }
        }
        .animation(.snappy(duration: 0.4), value: choosing)
        .animation(.snappy(duration: 0.4), value: country)
        .onAppear { fill() }
        .onChange(of: lands) { _, _ in fill() }
    }

    /// Schritt 1: das Land, groß zum Drehen. Ein Tipp nimmt es.
    private var countries: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack { Text(T("Land")).font(.pt(17, .medium)).foregroundStyle(Palette.soft); Spacer(); key(T("Fertig")) { take(turning) } }.frame(minHeight: 48)
            if !turning.isEmpty {
                BigWheel(ids: lands.map(\.id), at: $turning, rowHeight: 70, height: 372, bow: 12, arrow: true, tap: { id in
                    Task { try? await Task.sleep(for: .milliseconds(320)); take(id) }
                }, say: { id in lands.first { $0.id == id }?.name ?? id }) { id in
                    HStack(spacing: 16) {
                        RoundFlag(code: id, size: 50, flat: true)
                        Text(lands.first { $0.id == id }?.name ?? id).font(.fixed(42, .heavy)).tracking(-1.4).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.6)
                    }
                }
                .padding(.leading, -6).accessibilityLabel(T("Land"))
            }
        }
    }

    /// Schritt 2: Bundesland oder Kanton auf dem Bogen.
    private func chosen(_ land: RegionLand) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) {
                RoundFlag(code: land.id, size: 44, flat: true)
                VStack(alignment: .leading, spacing: 0) {
                    Text(T("Land")).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                    Text(land.name).font(Typo.strong).foregroundStyle(Palette.ink)
                }
                Spacer(minLength: 8)
                if lands.count > 1 { key(T("Ändern")) { turning = land.id; choosing = true } }
            }
            .frame(minHeight: 48)
            Text(land.word).font(.pt(17, .medium)).foregroundStyle(Palette.soft).padding(.top, 26)
            Text(place?.name ?? " ").font(.fixed(46, .heavy)).tracking(-1.7).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.5)
                .contentTransition(.numericText()).frame(maxWidth: .infinity, alignment: .leading).frame(height: 58)
                .animation(.snappy(duration: 0.28), value: region)
            Text(place.map { LandTones.line(land.id, $0.id, $0.name) } ?? " ").font(.pt(17, .medium)).foregroundStyle(Palette.soft)
                .contentTransition(.opacity).animation(.snappy(duration: 0.28), value: region)
            StateDial(country: land.id, states: land.states, at: $region).id(land.id)
                .padding(.horizontal, -24).padding(.top, 18).accessibilityLabel(land.word)
        }
    }

    private func key(_ t: String, _ go: @escaping () -> Void) -> some View {
        Button { Haptics.tap(); go() } label: {
            Text(t).font(.pt(15, .semibold)).foregroundStyle(Palette.ink).padding(.horizontal, 16).frame(height: 38).background(Palette.fill, in: Capsule())
        }
        .buttonStyle(PressStyle())
    }
    private func take(_ id: String) {
        guard let l = lands.first(where: { $0.id == id }) else { return }
        Haptics.select()
        if id != country { region = first(l); country = id }
        choosing = false
    }
    private func first(_ l: RegionLand) -> String {
        let usual = l.id == "DE" ? "BY" : l.id == "AT" ? "9" : "ZH"
        return l.states.contains { $0.id == usual } ? usual : l.states.first?.id ?? ""
    }
    private func fill() {
        if turning.isEmpty { turning = lands.first { $0.id == country }?.id ?? lands.first?.id ?? "" }
        if let l = land, place == nil { region = first(l) }
    }
}

/// Runde Landesfarben auf einem Bogen, darunter eine Skala, die mitläuft. Die Mitte zählt.
private struct StateDial: View {
    let country: String
    let states: [RegionLand.State]
    @Binding var at: String
    @State private var needle = WheelNeedle()
    private let step: CGFloat = 122, disc: CGFloat = 104

    init(country: String, states: [RegionLand.State], at: Binding<String>) { self.country = country; self.states = states; _at = at }

    var body: some View {
        GeometryReader { room in
            let wide = room.size.width, step = self.step
            VStack(spacing: 0) {
                Capsule().fill(Palette.link).frame(width: 3, height: 22)
                ScrollView(.horizontal) {
                    LazyHStack(alignment: .top, spacing: 0) {
                        ForEach(states) { s in
                            VStack(spacing: 8) {
                                Group { if let c = LandTones.of(country + "-" + s.id) { LandDisc(stripes: c) } else { Palette.fill } }
                                    .frame(width: disc, height: disc).clipShape(Circle())
                                    .overlay { Circle().strokeBorder(.black.opacity(0.08), lineWidth: 1) }
                                // In der Mitte steht der Name schon groß oben: dort blendet er aus.
                                Text(s.name).font(.pt(14, .semibold)).foregroundStyle(Palette.ink).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.8)
                                    .frame(width: step - 6, height: 40, alignment: .top)
                                    .visualEffect { c, g in c.opacity(min(1, max(0, Double(abs(g.frame(in: .named("bogen")).midX - wide / 2) / step) * 2 - 0.6))) }
                            }
                            .frame(width: step).padding(.top, 10).contentShape(Rectangle())
                            .onTapGesture { at = s.id }
                            .visualEffect { c, g in
                                let d = (g.frame(in: .named("bogen")).midX - wide / 2) / step, far = min(abs(d), 2.4)
                                return c.scaleEffect(1 - min(far, 1) * 0.2)
                                    .rotationEffect(.degrees(Double(max(-2.4, min(2.4, d))) * 7))
                                    .offset(y: far * far * 15)
                                    .opacity(1 - min(Double(far), 1.6) * 0.42)
                            }
                        }
                    }
                    .padding(.horizontal, max(0, (wide - step) / 2))
                }
                .scrollIndicators(.hidden).scrollClipDisabled()
                .modifier(WheelDrive(ids: states.map(\.id), step: step, axis: .horizontal, at: $at, needle: needle))
                .frame(height: 176)
                .coordinateSpace(.named("bogen"))
                DialRuler(needle: needle, step: step, count: states.count).frame(height: 44)
                    .overlay { Capsule().fill(Palette.link).frame(width: 3, height: 44) }
            }
        }
        .frame(height: 246)
        // Der Bogen läuft in jeder Sprache von links nach rechts.
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement(children: .ignore)
        .accessibilityValue(states.first { $0.id == at }?.name ?? "")
        .accessibilityAdjustableAction { way in
            guard let i = states.firstIndex(where: { $0.id == at }) else { return }
            let n = way == .increment ? i + 1 : i - 1
            if states.indices.contains(n) { at = states[n].id }
        }
    }
}

private struct DialRuler: View {
    let needle: WheelNeedle
    let step: CGFloat
    let count: Int
    var body: some View {
        let now = needle.at
        Canvas { c, size in
            let gap = step / 6, mid = size.width / 2
            for k in 0...max(0, (count - 1) * 6) {
                let x = mid + CGFloat(k) * gap - now
                guard x > 0, x < size.width else { continue }
                let main = k % 6 == 0, high: CGFloat = main ? 24 : 12
                let near = 1 - abs(x - mid) / mid
                c.fill(Path(roundedRect: CGRect(x: x - 1, y: (size.height - high) / 2, width: 2, height: high), cornerRadius: 1), with: .color(Palette.ink.opacity((main ? 0.5 : 0.26) * near)))
            }
        }
        .accessibilityHidden(true)
    }
}
