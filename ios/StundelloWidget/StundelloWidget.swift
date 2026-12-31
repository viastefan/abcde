import ActivityKit
import SwiftUI
import WidgetKit

@main
struct StundelloWidgets: WidgetBundle {
    var body: some Widget {
        ShiftLiveActivity()
        ShiftGlanceWidget()
    }
}

private extension Color {
    init(_ hex: UInt32) { self.init(red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255) }
}
/// Der wandernde Markenverlauf, wie im S beim Laden der Website: tiefes Blau, Hellblau, Sand.
private let glow = LinearGradient(colors: [Color(0x1252A5), Color(0x84C8FF), Color(0xF7E3BE)], startPoint: .leading, endPoint: .trailing)

struct ShiftLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: ShiftActivity.self) { ctx in
            LockCard(attributes: ctx.attributes, state: ctx.state, late: ctx.isStale)
                .activityBackgroundTint(Color(0x0D0F11).opacity(0.82))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { ctx in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Mark(height: 30).padding(.leading, 6).padding(.top, 4) }
                DynamicIslandExpandedRegion(.trailing) {
                    Clock(state: ctx.state, late: ctx.isStale).font(.system(size: 26, weight: .semibold)).monospacedDigit().multilineTextAlignment(.trailing).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: 116, alignment: .trailing).padding(.trailing, 4)
                }
                DynamicIslandExpandedRegion(.center) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(headline(ctx.attributes, ctx.state, ctx.isStale)).font(.system(size: 13, weight: .medium)).foregroundStyle(.white.opacity(0.7))
                        Text(ctx.attributes.site).font(.system(size: 17, weight: .semibold)).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    if ctx.state.phase == .soon { StartKey(attributes: ctx.attributes).padding(.top, 6) }
                }
            } compactLeading: {
                Mark(height: 20)
            } compactTrailing: {
                // Ab einer Stunde steht „2:00:12" da: mit 48 Punkten Breite wurde daraus „2:0…" (Bild von Stefan, 31.12.2026, 20:22).
                Clock(state: ctx.state, late: ctx.isStale).monospacedDigit().font(.system(size: 14, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
                    .frame(width: ctx.state.phase == .running ? 57 : ctx.state.phase == .soon ? 44 : nil, alignment: .trailing).multilineTextAlignment(.trailing)
            } minimal: {
                Mark(height: 18)
            }
            .keylineTint(Color(0x84C8FF))
        }
    }
}

private func headline(_ a: ShiftActivity, _ s: ShiftActivity.ContentState, _ late: Bool) -> String {
    switch s.phase {
    case .soon: return late ? a.words.now : a.words.soon
    case .running: return a.words.running
    case .paused: return a.words.paused
    }
}

private struct Mark: View {
    let height: CGFloat
    var body: some View { Image("S").resizable().scaledToFit().frame(height: height).accessibilityHidden(true) }
}

/// Die Zeit läuft vom System aus weiter, ohne dass die App etwas tun muss.
private struct Clock: View {
    let state: ShiftActivity.ContentState
    let late: Bool
    var body: some View {
        switch state.phase {
        case .soon:
            if late || state.at <= Date() { Text(state.at, style: .time) }
            else { Text(timerInterval: Date()...state.at, countsDown: true).contentTransition(.numericText(countsDown: true)) }
        case .running: Text(timerInterval: state.at...state.at.addingTimeInterval(86_400), countsDown: false)
        case .paused: Text(state.frozen ?? "")
        }
    }
}

private struct StartKey: View {
    let attributes: ShiftActivity
    var body: some View {
        Link(destination: attributes.startURL) {
            HStack(spacing: 8) {
                Image(systemName: "play.fill").font(.system(size: 13, weight: .bold))
                Text(attributes.words.start).font(.system(size: 16, weight: .semibold))
            }
            .foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 42)
            .background(Color(0x1F7AF0), in: Capsule())
        }
    }
}

private struct LockCard: View {
    let attributes: ShiftActivity
    let state: ShiftActivity.ContentState
    let late: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .center, spacing: 14) {
                Mark(height: 38)
                VStack(alignment: .leading, spacing: 0) {
                    Text(headline(attributes, state, late)).font(.system(size: 15, weight: .medium)).foregroundStyle(.white.opacity(0.72))
                    Text(attributes.site).font(.system(size: 18, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.8)
                }
                Spacer(minLength: 8)
                Clock(state: state, late: late).font(.system(size: 32, weight: .semibold)).monospacedDigit().tracking(-0.8)
                    .multilineTextAlignment(.trailing).lineLimit(1).minimumScaleFactor(0.6).frame(maxWidth: 130, alignment: .trailing)
            }
            if state.phase == .soon {
                if !late {
                    // Der Balken füllt sich in den letzten zehn Minuten, im Verlauf der Marke.
                    ProgressView(timerInterval: state.at.addingTimeInterval(-ShiftActivity.lead)...state.at, countsDown: false, label: { EmptyView() }, currentValueLabel: { EmptyView() })
                        .progressViewStyle(.linear).tint(glow)
                }
                StartKey(attributes: attributes)
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 18).padding(.vertical, 16)
    }
}


// MARK: - Widget auf dem Home-Bildschirm und dem Sperrbildschirm

/// Je Konto etwas anderes (M7, 30.12.2026): Kraft die laufende oder nächste Schicht, Leitung wer im Einsatz ist und was zur Freigabe
/// wartet, Auftraggeber der nächste Termin am eigenen Objekt. Klein, mittel und Sperrbildschirm. Das Widget startet nie selbst eine
/// Schicht: die Taste öffnet die App an der Frage „Schicht starten", gestartet wird dort von der Person.
struct ShiftGlanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "de.stundello.app.schicht", provider: GlanceProvider()) { entry in
            GlanceView(entry: entry)
                .containerBackground(.background, for: .widget)
        }
        .configurationDisplayName("Stundello")
        .description(local(["Schicht und Team", "Shift and team", "Zmiana i zespół", "Смена и команда"]))
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

/// Nur für den Zustand ohne Daten: da hat die App noch keine Texte geschrieben. Reihenfolge de, en, pl, ru.
private func local(_ words: [String]) -> String {
    switch Locale.preferredLanguages.first?.prefix(2) {
    case "de": return words[0]
    case "pl": return words[2]
    case "ru": return words[3]
    default: return words[1]
    }
}

struct GlanceEntry: TimelineEntry { let date: Date; let glance: ShiftGlance? }

struct GlanceProvider: TimelineProvider {
    func placeholder(in context: Context) -> GlanceEntry { GlanceEntry(date: Date(), glance: nil) }
    func getSnapshot(in context: Context, completion: @escaping (GlanceEntry) -> Void) { completion(GlanceEntry(date: Date(), glance: ShiftGlance.read())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<GlanceEntry>) -> Void) {
        let g = ShiftGlance.read(), now = Date()
        // Die Uhr läuft von selbst. Ein neues Bild braucht es um Mitternacht („Morgen" wird „Heute") und am Ende des Einsatzes.
        var dates = [now]
        if let g, g.phase == .soon {
            let night = Calendar.current.startOfDay(for: now).addingTimeInterval(86_400)
            // Und zehn Minuten vor dem Beginn: ab da steht „Schicht starten" da.
            dates += [night, night.addingTimeInterval(86_400), g.at?.addingTimeInterval(-600), g.until].compactMap { $0 }.filter { $0 > now }.sorted()
        }
        completion(Timeline(entries: dates.map { GlanceEntry(date: $0, glance: g) }, policy: .after(now.addingTimeInterval(1800))))
    }
}

private struct GlanceView: View {
    @Environment(\.widgetFamily) private var family
    let entry: GlanceEntry
    private var g: ShiftGlance? { entry.glance }
    private let blue = Color(0x1F7AF0)

    private var kind: ShiftGlance.Kind { g?.kind ?? .worker }
    /// Der Einsatz ist vorbei, die App war seitdem nicht offen.
    private var old: Bool { g?.phase == .soon && (g?.until).map { entry.date >= $0 } == true }
    private var day: String {
        guard let g, let at = g.at else { return g?.day ?? "" }
        let cal = Calendar.current
        if cal.isDate(at, inSameDayAs: entry.date) { return g.today ?? g.day }
        if let next = cal.date(byAdding: .day, value: 1, to: entry.date), cal.isDate(at, inSameDayAs: next) { return g.tomorrow ?? g.day }
        return g.date ?? g.day
    }
    /// Die Taste „Schicht starten" nur für Kräfte und erst, wenn der Einsatz wirklich starten darf: ab zehn Minuten vorher, wie in der App.
    private var canStart: Bool {
        guard let g, kind == .worker, g.phase == .soon, !old, let at = g.at else { return false }
        return at.timeIntervalSince(entry.date) <= 600
    }
    private var link: URL {
        var c = URLComponents(string: "stundello://schicht")!
        if canStart {
            c.path = "/los"
            c.queryItems = [URLQueryItem(name: "objekt", value: g?.site ?? "")]
        }
        return c.url ?? URL(string: "stundello://schicht")!
    }

    var body: some View {
        Group {
            if family == .accessoryRectangular { lock }
            else if let g, !old {
                if kind == .lead { lead(g) }
                else if g.phase == .none { nothing(g.title, g.empty) }
                else { shift(g) }
            } else { nothing(g?.title ?? "Stundello", g?.stale ?? local(["App einmal öffnen", "Open the app once", "Otwórz aplikację", "Откройте приложение"])) }
        }
        // Klein kennt nur ein Ziel für die ganze Fläche.
        .widgetURL(link)
    }

    private func logo(_ height: CGFloat) -> some View {
        Image("Logo").resizable().scaledToFit().frame(height: height).accessibilityLabel("Stundello")
    }

    private func head(_ title: String) -> some View {
        HStack(spacing: 7) {
            logo(18)
            Text(title).font(.system(size: 14, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.85)
        }
    }

    /// Leer: das echte Logo groß, ein Satz darunter.
    private func nothing(_ title: String, _ text: String) -> some View {
        VStack(spacing: 8) {
            logo(family == .systemSmall ? 46 : 52)
            VStack(spacing: 1) {
                if title != "Stundello" { Text(title).font(.system(size: 14, weight: .medium)).foregroundStyle(.secondary).lineLimit(1) }
                Text(text).font(.system(size: 15, weight: .semibold)).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.85)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    // Kraft und Auftraggeber: Objekt, Zeit, Tag.
    @ViewBuilder private func shift(_ g: ShiftGlance) -> some View {
        if family == .systemMedium {
            VStack(alignment: .leading, spacing: 4) {
                head(g.title)
                Spacer(minLength: 0)
                Text(g.site).font(.system(size: 20, weight: .bold)).lineLimit(1).minimumScaleFactor(0.75)
                HStack(alignment: .bottom, spacing: 12) {
                    VStack(alignment: .leading, spacing: 1) {
                        clock(g, size: 32)
                        if g.phase == .soon { Text([day, g.hours].filter { !$0.isEmpty }.joined(separator: ", ")).font(.system(size: 14, weight: .medium)).foregroundStyle(.secondary).lineLimit(1) }
                    }
                    Spacer(minLength: 0)
                    if canStart { Link(destination: link) { key(g.start) } }
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            VStack(alignment: .leading, spacing: 2) {
                head(g.title)
                Spacer(minLength: 0)
                Text(g.site).font(.system(size: 16, weight: .bold)).lineLimit(1).minimumScaleFactor(0.7)
                clock(g, size: canStart ? 24 : 30)
                if canStart { key(g.start).padding(.top, 4) }
                else if g.phase == .soon {
                    Text(day).font(.system(size: 14, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
                    Text(g.hours).font(.system(size: 14, weight: .medium)).foregroundStyle(.secondary).lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func key(_ text: String) -> some View {
        Text(text).font(.system(size: 14, weight: .semibold)).foregroundStyle(.white).lineLimit(1).minimumScaleFactor(0.8)
            .padding(.horizontal, 14).frame(height: 30).background(blue, in: Capsule())
    }

    // Leitung: wer im Einsatz ist und was zur Freigabe wartet.
    @ViewBuilder private func lead(_ g: ShiftGlance) -> some View {
        let n = g.count ?? 0
        if family == .systemMedium {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    head(g.title)
                    Spacer(minLength: 8)
                    if let s = g.stamp { Text(s).font(.system(size: 14)).foregroundStyle(.secondary).lineLimit(1) }
                }
                Spacer(minLength: 0)
                HStack(spacing: 12) {
                    if n > 0 {
                        Text("\(n)").font(.system(size: 44, weight: .heavy)).monospacedDigit()
                        faces(g, size: 40)
                    } else {
                        Text(g.empty).font(.system(size: 20, weight: .bold)).lineLimit(2).minimumScaleFactor(0.8)
                    }
                    Spacer(minLength: 0)
                }
                if let a = g.approvals { Text(a).font(.system(size: 15, weight: .semibold)).foregroundStyle(blue).lineLimit(1) }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                head(g.title)
                Spacer(minLength: 0)
                if n > 0 {
                    HStack(spacing: 8) {
                        Text("\(n)").font(.system(size: 34, weight: .heavy)).monospacedDigit()
                        faces(g, size: 28)
                    }
                } else {
                    Text(g.empty).font(.system(size: 17, weight: .bold)).lineLimit(2).minimumScaleFactor(0.8)
                }
                if let a = g.approvals { Text(a).font(.system(size: 14, weight: .semibold)).foregroundStyle(blue).lineLimit(2).minimumScaleFactor(0.85) }
                else if let s = g.stamp { Text(s).font(.system(size: 14)).foregroundStyle(.secondary).lineLimit(1) }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private func faces(_ g: ShiftGlance, size: CGFloat) -> some View {
        HStack(spacing: -size * 0.22) {
            ForEach(Array((g.faces ?? []).prefix(3).enumerated()), id: \.offset) { _, initials in
                Text(initials).font(.system(size: max(12, size * 0.36), weight: .semibold))
                    .frame(width: size, height: size)
                    .background(blue.opacity(0.18), in: Circle())
                    .padding(2).background(.background, in: Circle())
            }
        }
    }

    @ViewBuilder private func clock(_ g: ShiftGlance, size: CGFloat) -> some View {
        Group {
            switch g.phase {
            case .running: if let at = g.at { Text(at, style: .timer) } else { Text("0:00") }
            case .paused: Text(g.frozen ?? "")
            case .soon: if let at = g.at { Text(at, style: .time) } else { Text(g.hours) }
            case .none: Text("")
            }
        }
        .font(.system(size: size, weight: .heavy)).monospacedDigit().foregroundStyle(g.phase == .running ? blue : Color.primary)
        .lineLimit(1).minimumScaleFactor(0.6)
    }

    private var lock: some View {
        VStack(alignment: .leading, spacing: 1) {
            HStack(spacing: 5) {
                Image("Logo").renderingMode(.template).resizable().scaledToFit().frame(height: 13)
                Text(g?.title ?? "Stundello").font(.system(size: 13, weight: .semibold)).lineLimit(1)
            }
            if let g, !old {
                if kind == .lead {
                    Text((g.count ?? 0) > 0 ? "\(g.count ?? 0)  \((g.faces ?? []).joined(separator: " "))" : g.empty).font(.system(size: 15, weight: .bold)).lineLimit(1)
                    if let a = g.approvals { Text(a).font(.system(size: 13, weight: .medium)).lineLimit(1) }
                } else if g.phase != .none {
                    Text(g.site).font(.system(size: 15, weight: .bold)).lineLimit(1)
                    if g.phase == .soon { Text([day, g.hours].filter { !$0.isEmpty }.joined(separator: ", ")).font(.system(size: 13, weight: .medium)).lineLimit(1) }
                    else { clock(g, size: 14) }
                } else { Text(g.empty).font(.system(size: 14, weight: .semibold)).lineLimit(2) }
            } else { Text(g?.stale ?? local(["App einmal öffnen", "Open the app once", "Otwórz aplikację", "Откройте приложение"])).font(.system(size: 14, weight: .semibold)).lineLimit(2) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
