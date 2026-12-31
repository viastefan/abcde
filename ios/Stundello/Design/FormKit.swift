import SwiftUI

// MARK: - Ruhige Fenster zum Anlegen (Stefan, 16.12.2026, 1:08 Uhr)
// Ein großes Feld, darunter wenige Zeilen mit Vorauswahl. Eine Zeile geht erst beim
// Antippen auf, immer nur eine. Die Haupttaste steht fest am unteren Rand.

struct FormSheet<Content: View>: View {
    let title: String
    let button: String
    let ready: Bool
    let busy: Bool
    var error: String? = nil
    /// Während Aven zuhört oder getippt wird, gehört der Platz unten dem Feld.
    var quiet = false
    let go: () -> Void
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                // Fragt Nello oben (NelloFill), ist seine Frage der Titel.
                if !title.isEmpty { Text(title).sheetTitle() }
                content
                if let error {
                    Text(error).font(.pt(15, .semibold)).foregroundStyle(Palette.danger)
                        .frame(maxWidth: .infinity, alignment: .leading).padding(16)
                        .background(Palette.danger.opacity(0.1), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            // Unter dem Griff derselbe Abstand wie in allen Blättern; unten Luft, damit die Taste nichts verdeckt.
            .padding(.horizontal, 24).padding(.top, Metrics.gripSpace).padding(.bottom, 36)
        }
        .scrollBounceBehavior(.basedOnSize)
        .scrollIndicators(.hidden)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if !quiet {
            BigButton(title: button, busy: busy, go: go).disabled(!ready)
                .padding(.horizontal, 24).padding(.top, 14).padding(.bottom, 12)
                .background {
                    LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.98), location: 0.2)], startPoint: .top, endPoint: .bottom)
                        .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .animation(.schifta, value: quiet)
        .pageBackground()
    }
}

/// Inhalt scrollt, die Haupttasten bleiben immer unten angeheftet, auch wenn der Inhalt kurz oder lang ist
/// (Stefan, 26.12.2026, 17:12: „Buttons, wenn der Inhalt zu klein ist, immer unten anheften"). Gleicher Abstand zum Rand in jedem Fenster.
struct FootScroll<Content: View, Foot: View>: View {
    @ViewBuilder let content: Content
    @ViewBuilder let foot: Foot
    var body: some View {
        ScrollView { content }
            .scrollBounceBehavior(.basedOnSize)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 10) { foot }
                    .frame(maxWidth: .infinity).padding(.horizontal, Metrics.pagePadding).padding(.top, 16).padding(.bottom, 4)
                    .background {
                        LinearGradient(stops: [.init(color: Palette.paper.opacity(0), location: 0), .init(color: Palette.paper.opacity(0.94), location: 0.24)], startPoint: .top, endPoint: .bottom)
                            .ignoresSafeArea(edges: .bottom).allowsHitTesting(false)
                    }
            }
    }
}

/// Großes Feld: hier steht der Name. Gleiche Fläche wie jedes Feld, nur größere Schrift.
struct FormHero: View {
    let hint: String
    @Binding var text: String
    @FocusState private var writing: Bool
    var body: some View {
        TextField(hint, text: $text, prompt: Text(hint).foregroundStyle(Palette.faint), axis: .vertical)
            .font(.pt(23, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).tint(Palette.calm).lineLimit(1...8)
            .focused($writing)
            .padding(.horizontal, 20).padding(.vertical, 19)
            .fieldGround(writing, radius: 22)
            .onTapGesture { writing = true }
    }
}

/// Zeilen zum Ausfüllen: jede ist eine eigene Kachel, mit gleichem Abstand und gleichen Ecken (Stefan, 31.12.2026, 22:50). Vorher war
/// alles ein großer grauer Kasten.
struct FormCard<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(spacing: 8) {
            Group(subviews: content) { parts in
                ForEach(parts) { part in part.formTile() }
            }
        }
    }
}

/// Zum Lesen: mehrere Zeilen in einer ruhigen Karte.
struct FormList<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(spacing: 0) { content }.padding(.vertical, 8).cardGround()
    }
}

extension View {
    /// Eine Kachel im Formular. Felder und Kapseln darauf werden weiß.
    func formTile(on: Bool = false) -> some View {
        let shape = RoundedRectangle(cornerRadius: 22, style: .continuous)
        return frame(maxWidth: .infinity)
            .environment(\.onTile, true)
            .background {
                shape.fill(Palette.surface)
                    .overlay { shape.fill(Palette.picked).opacity(on ? 1 : 0) }
                    .overlay { shape.strokeBorder(Palette.edge, lineWidth: 0.8) }
            }
    }
}

/// Zeichen auf Weiß, darüber klein der Name, darunter der gewählte Wert. Ist noch nichts gewählt, steht nur der Name da.
struct FormRowLabel: View {
    let symbol: String
    let title: String
    let value: String
    var missing = false
    var open: Bool? = nil
    /// Gewähltes Objekt: statt des Zeichens sein Bild.
    var site: String? = nil
    var body: some View {
        HStack(spacing: 14) {
            if let site { SitePhotoBadge(name: site, size: 40) } else {
                Group {
                    // „i3d-…" sind die Zeichen der App, alles andere Apple-Symbole.
                    if symbol.hasPrefix("i3d-") { GlowIcon(name: String(symbol.dropFirst(4)), size: 23) }
                    else { Image(systemName: symbol).font(.mark(16, .semibold)).foregroundStyle(Palette.ink) }
                }
                .frame(width: 40, height: 40).background(Palette.lift, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(value.isEmpty ? Typo.strong : Typo.small).foregroundStyle(value.isEmpty ? Palette.ink : Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                // Kurze Werte und Namen immer in einer Zeile, eigene Sätze dürfen umbrechen.
                if !value.isEmpty { Text(value).font(Typo.strong).foregroundStyle(Palette.ink).lineLimit(value.count > 34 ? 3 : 1).minimumScaleFactor(0.75).multilineTextAlignment(.leading) }
            }
            Spacer(minLength: 4)
            Image(systemName: "chevron.down").font(.mark(12, .bold)).foregroundStyle(Palette.faint)
                .rotationEffect(.degrees(open == nil ? -90 : open == true ? 180 : 0))
        }
        .padding(.leading, 12).padding(.trailing, 18).padding(.vertical, 10).frame(minHeight: 62).contentShape(Rectangle())
    }
}

struct FormRow<Extra: View>: View {
    let id: String
    let symbol: String
    let title: String
    let value: String
    var missing = false
    @Binding var open: String
    @ViewBuilder let extra: Extra

    var body: some View {
        let on = open == id
        VStack(alignment: .leading, spacing: 0) {
            Button { Haptics.select(); withAnimation(.schifta) { open = on ? "" : id } } label: {
                FormRowLabel(symbol: symbol, title: title, value: value, missing: missing, open: on, site: id == "site" && !value.isEmpty && value != T("Ohne") ? value : nil)
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
            if on {
                extra
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 12).padding(.top, 4).padding(.bottom, 12)
                    .transition(.opacity)
            }
        }
        // Beim Auf- und Zuklappen bleibt der Inhalt in seiner Zeile und läuft nicht über die nächste (26.12.2026).
        .clipped()
    }
}

/// Arbeitszeit eintragen: Von und Bis groß nebeneinander, darunter Pause und was dabei herauskommt. Vier gleiche Kacheln, ein Tipp
/// öffnet darunter das Rad oder die Pausen (Stefan, 31.12.2026, 22:50). In „Nachtragen" und „Zeit korrigieren".
struct TimeBlock: View {
    @Binding var from: Date
    @Binding var to: Date
    @Binding var pause: Int
    var pauses = [0, 15, 30, 45, 60]
    /// „8:00 Std." oder kurz, was nicht passt.
    let worked: String
    let fits: Bool
    /// Welche Kachel offen ist: „from", „to", „pause".
    @Binding var open: String

    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) { clock("from", T("Von"), from); clock("to", T("Bis"), to) }
            if open == "from" || open == "to" {
                DatePicker("", selection: open == "from" ? $from : $to, displayedComponents: .hourAndMinute)
                    .datePickerStyle(.wheel).labelsHidden().frame(maxWidth: .infinity).frame(height: 172).clipped()
                    .id(open).formTile().transition(.opacity)
            }
            HStack(spacing: 8) {
                tile("pause", T("Pause")) {
                    Text(pause == 0 ? T("Ohne") : T("%@ Min.", "\(pause)")).font(.pt(21, .bold)).tracking(-0.4).foregroundStyle(Palette.ink)
                        .lineLimit(1).minimumScaleFactor(0.75).contentTransition(.numericText())
                }
                VStack(alignment: .leading, spacing: 2) {
                    if fits { Text(T("Arbeitszeit")).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85) }
                    Text(worked).font(fits ? .pt(21, .bold) : .pt(16, .semibold)).tracking(-0.3).foregroundStyle(fits ? Palette.ink : Palette.danger)
                        .lineLimit(fits ? 1 : 2).minimumScaleFactor(0.75).contentTransition(.numericText())
                }
                .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
                .formTile().accessibilityElement(children: .combine)
            }
            if open == "pause" {
                HStack(spacing: 6) { ForEach(pauses, id: \.self) { choice($0) } }
                    .padding(8).formTile().transition(.opacity)
            }
        }
    }

    private func choice(_ p: Int) -> some View {
        let on = pause == p
        return Button { Haptics.select(); withAnimation(.schifta) { pause = p } } label: {
            Text(p == 0 ? T("Ohne") : "\(p)").font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(SoftFill()), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(p == 0 ? T("Ohne") : T("%@ Min.", "\(p)")).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func clock(_ id: String, _ label: String, _ at: Date) -> some View {
        tile(id, label) {
            Text(CorrectionSheet.text(at)).font(.pt(34, .heavy)).tracking(-1.2).monospacedDigit().foregroundStyle(Palette.ink)
                .lineLimit(1).minimumScaleFactor(0.7).contentTransition(.numericText())
        }
    }

    private func tile<V: View>(_ id: String, _ label: String, @ViewBuilder _ value: () -> V) -> some View {
        let on = open == id
        return Button { Haptics.select(); withAnimation(.schifta) { open = on ? "" : id } } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(label).font(Typo.small).foregroundStyle(Palette.soft)
                value()
            }
            .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
            .formTile(on: on).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct FormCell { var id: String; var label: String; var value: String; var big = false }

/// Zwei Angaben nebeneinander: klein der Name, groß der Wert. Was offen ist, steht breit darunter (Stefan, 31.12.2026, 23:07).
struct FormPair<Extra: View>: View {
    let left: FormCell
    var right: FormCell?
    @Binding var open: String
    @ViewBuilder let extra: (String) -> Extra

    var body: some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) { tile(left); if let right { tile(right) } }
            if open == left.id || open == right?.id { extra(open).id(open).padding(8).formTile().transition(.opacity) }
        }
    }

    private func tile(_ c: FormCell) -> some View {
        let on = open == c.id
        return Button { Haptics.select(); withAnimation(.schifta) { open = on ? "" : c.id } } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(c.label).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                Text(c.value).font(.pt(c.big ? 30 : 18, c.big ? .heavy : .bold)).tracking(c.big ? -1 : -0.3).monospacedDigit().foregroundStyle(Palette.ink)
                    .lineLimit(1).minimumScaleFactor(0.7).contentTransition(.numericText())
            }
            .padding(.horizontal, 16).padding(.vertical, 12).frame(maxWidth: .infinity, minHeight: 68, alignment: .leading)
            .formTile(on: on).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Auswahl in einer offenen Kachel: gleich breite Felder statt Kapseln, die zufällig umbrechen.
struct TileChoices: View {
    let items: [(id: String, name: String)]
    let at: String
    var columns = 3
    let pick: (String) -> Void
    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 6), count: columns), spacing: 6) {
            ForEach(items, id: \.id) { i in
                let on = at == i.id
                Button { Haptics.select(); withAnimation(.schifta) { pick(i.id) } } label: {
                    Text(i.name).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).lineLimit(1).minimumScaleFactor(0.7).padding(.horizontal, 6)
                        .frame(maxWidth: .infinity, minHeight: 46)
                        .background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(SoftFill()), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
                        .contentShape(Rectangle())
                }
                .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }
}

/// Schalter als Kachel.
struct FormToggle: View {
    let title: String
    @Binding var on: Bool
    var body: some View {
        Toggle(isOn: $on) { Text(title).font(Typo.strong).foregroundStyle(Palette.ink).fixedSize(horizontal: false, vertical: true) }.tint(Palette.switchOn)
            .padding(.horizontal, 16).padding(.vertical, 12).frame(minHeight: 60).formTile()
    }
}

/// Tag wählen: die letzten Tage als gleich hohe Tasten, der Kalender daneben für alles davor.
struct DayPick: View {
    @Binding var day: Date
    @Binding var open: String
    private func back(_ n: Int) -> Date { Calendar.current.date(byAdding: .day, value: -n, to: Date()) ?? Date() }
    private func isOn(_ n: Int) -> Bool { Calendar.current.isDate(day, inSameDayAs: back(n)) }

    var body: some View {
        let earlier = !(0..<3).contains { isOn($0) }
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                ForEach(0..<3, id: \.self) { n in
                    key(isOn(n), long: n == 2, { day = back(n); open = "" }) { word(n == 0 ? T("Heute") : n == 1 ? T("Gestern") : T("Vorgestern")) }
                }
                key(earlier || open == "day", { open = open == "day" ? "" : "day" }) {
                    if earlier { word(Fmt.dayMonth(day)) } else { GlowIcon(name: "kalender", size: 23) }
                }
                .frame(maxWidth: earlier ? .infinity : 56).accessibilityLabel(T("Anderer Tag"))
            }
            if open == "day" {
                // Feste Höhe und keine Mitbewegung: der Kalender rechnete beim Aufklappen in jedem Bild neu und ruckelte.
                DatePicker("", selection: $day, in: ...Date(), displayedComponents: .date).datePickerStyle(.graphical).labelsHidden().tint(Palette.switchOn)
                    .frame(maxWidth: .infinity).frame(height: 340, alignment: .top).padding(12)
                    .transaction { $0.animation = nil }
                    .formTile().transition(.opacity)
            }
        }
    }

    private func word(_ t: String) -> some View { Text(t).font(.pt(16, .semibold)).lineLimit(1).minimumScaleFactor(0.75) }

    /// Das lange Wort bekommt seinen Platz, die anderen teilen sich den Rest: nichts wird klein gestaucht.
    private func key<V: View>(_ on: Bool, long: Bool = false, _ go: @escaping () -> Void, @ViewBuilder label: () -> V) -> some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            label().foregroundStyle(Palette.ink).padding(.horizontal, long ? 14 : 4).frame(maxWidth: long ? nil : .infinity, minHeight: 48)
                .background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(SoftFill()), in: RoundedRectangle(cornerRadius: 18, style: .continuous)).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle()).layoutPriority(long ? 1 : 0).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Person zum Antippen: Gesicht und Vorname in einer Kapsel, gewählt gefüllt. Überall dieselbe, im Plan, beim Einteilen und in Ansagen.
struct FaceChip: View {
    let name: String
    let email: String
    let on: Bool
    /// Statt des Vornamens, wenn zwei gleich heißen („Stefan D.").
    var label: String? = nil
    let go: () -> Void
    var body: some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            HStack(spacing: 8) {
                // Oben, unten und links gleich viel Luft. Der Tipp wählt, auch auf dem Gesicht: er öffnet hier nie das Profil.
                Avatar(name: name, size: 34, email: email, opens: false)
                Text(label ?? name.split(separator: " ").first.map(String.init) ?? name).font(Typo.strong).foregroundStyle(on ? Palette.pickedInk : Palette.ink).lineLimit(1)
            }
            .padding(.leading, 4).padding(.trailing, 16).frame(height: 46)
            .background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(SoftFill()), in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityLabel(name).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// Auswahl-Kapsel: gewählt ist sie gefüllt, die Schrift immer in der Gegenfarbe.
struct PickChip<Lead: View>: View {
    let title: String
    let on: Bool
    let go: () -> Void
    @ViewBuilder let lead: Lead
    var body: some View {
        Button { Haptics.select(); withAnimation(.schifta) { go() } } label: {
            HStack(spacing: 9) {
                lead
                Text(title).font(.pt(15, .semibold)).lineLimit(1)
            }
            .foregroundStyle(on ? Palette.pickedInk : Palette.ink)
            .padding(.horizontal, 17).frame(minHeight: 44)
            .background(on ? AnyShapeStyle(Palette.picked) : AnyShapeStyle(SoftFill()), in: Capsule())
        }
        .buttonStyle(PressStyle()).accessibilityAddTraits(on ? .isSelected : [])
    }
}
extension PickChip where Lead == EmptyView {
    init(_ title: String, on: Bool, go: @escaping () -> Void) { self.init(title: title, on: on, go: go) { EmptyView() } }
}

// MARK: - Angefangenes behalten

/// Blätter mit vielen Feldern: wischt man eines aus Versehen weg, steht beim nächsten Öffnen alles wieder da (eine Stunde lang).
/// Nur im Arbeitsspeicher und je Konto, nie auf der Platte: Unfall und Formulare sind persönlich.
@MainActor
enum Unsent {
    private static var box: [String: (at: Date, value: Any)] = [:]
    private static func key(_ what: String) -> String { (AppState.current?.me?.email.lowercased() ?? "") + "|" + what }

    static func keep<T>(_ what: String, _ value: T?) {
        if let value { box[key(what)] = (at: Date(), value: value) } else { box[key(what)] = nil }
    }

    static func take<T>(_ what: String, as type: T.Type) -> T? {
        guard let hit = box[key(what)], Date().timeIntervalSince(hit.at) < 3600 else { return nil }
        return hit.value as? T
    }
}
