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
                    Clock(state: ctx.state, late: ctx.isStale).font(.system(size: 26, weight: .semibold)).monospacedDigit().multilineTextAlignment(.trailing).frame(maxWidth: 110, alignment: .trailing).padding(.trailing, 4)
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
                Clock(state: ctx.state, late: ctx.isStale).monospacedDigit().font(.system(size: 14, weight: .semibold)).frame(maxWidth: 48).multilineTextAlignment(.trailing)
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
            .background(Color(0x4B9BF0), in: Capsule())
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

/// Nächste Schicht oder die laufende Zeit, klein und mittel, dazu eine Zeile für den Sperrbildschirm. Ein Tipp öffnet die App auf „Heute".
struct ShiftGlanceWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "de.stundello.app.schicht", provider: GlanceProvider()) { entry in
            GlanceView(entry: entry)
                .containerBackground(.background, for: .widget)
                .widgetURL(URL(string: "stundello://schicht"))
        }
        .configurationDisplayName("Stundello")
        .description("Schicht")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

struct GlanceEntry: TimelineEntry { let date: Date; let glance: ShiftGlance? }

struct GlanceProvider: TimelineProvider {
    func placeholder(in context: Context) -> GlanceEntry { GlanceEntry(date: Date(), glance: nil) }
    func getSnapshot(in context: Context, completion: @escaping (GlanceEntry) -> Void) { completion(GlanceEntry(date: Date(), glance: ShiftGlance.read())) }
    func getTimeline(in context: Context, completion: @escaping (Timeline<GlanceEntry>) -> Void) {
        let g = ShiftGlance.read()
        // Die Uhr im Widget läuft von selbst. Neu gelesen wird, wenn die App etwas ändert, sonst jede halbe Stunde.
        completion(Timeline(entries: [GlanceEntry(date: Date(), glance: g)], policy: .after(Date().addingTimeInterval(1800))))
    }
}

private struct GlanceView: View {
    @Environment(\.widgetFamily) private var family
    let entry: GlanceEntry
    private var g: ShiftGlance? { entry.glance }
    private let blue = Color(0x4B9BF0)

    var body: some View {
        switch family {
        case .accessoryRectangular: lock
        case .systemMedium: HStack(alignment: .center, spacing: 16) { main; Spacer(minLength: 0); mark(size: 44) }
        default: main
        }
    }

    private var main: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(g?.title ?? "Stundello").font(.system(size: 13, weight: .semibold)).foregroundStyle(.secondary).lineLimit(1)
            if let g, g.phase != .none {
                Text(g.site).font(.system(size: 17, weight: .bold)).lineLimit(1).minimumScaleFactor(0.8)
                clock(g).font(.system(size: 28, weight: .heavy)).monospacedDigit().foregroundStyle(g.phase == .soon ? Color.primary : blue).lineLimit(1).minimumScaleFactor(0.6)
                if g.phase == .soon { Text([g.day, g.hours].filter { !$0.isEmpty }.joined(separator: ", ")).font(.system(size: 13, weight: .medium)).foregroundStyle(.secondary).lineLimit(1).minimumScaleFactor(0.8) }
            } else {
                Text(g?.empty ?? "").font(.system(size: 17, weight: .bold)).lineLimit(2)
                Spacer(minLength: 0)
                Text(g?.start ?? "Öffnen").font(.system(size: 14, weight: .semibold)).foregroundStyle(.white).padding(.horizontal, 12).frame(height: 30).background(blue, in: Capsule())
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    @ViewBuilder private func clock(_ g: ShiftGlance) -> some View {
        switch g.phase {
        case .running: if let at = g.at { Text(at, style: .timer) } else { Text("0:00") }
        case .paused: Text(g.frozen ?? "")
        case .soon: if let at = g.at { Text(at, style: .time) } else { Text(g.hours) }
        case .none: Text("")
        }
    }

    private var lock: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(g?.title ?? "Stundello").font(.system(size: 12, weight: .semibold)).lineLimit(1)
            if let g, g.phase != .none {
                Text(g.site).font(.system(size: 15, weight: .bold)).lineLimit(1)
                if g.phase == .soon { Text([g.day, g.hours].filter { !$0.isEmpty }.joined(separator: ", ")).font(.system(size: 12, weight: .medium)).lineLimit(1) }
                else { clock(g).font(.system(size: 14, weight: .semibold)).monospacedDigit() }
            } else { Text(g?.empty ?? "").font(.system(size: 14, weight: .semibold)).lineLimit(1) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func mark(size: CGFloat) -> some View {
        Text("S").font(.system(size: size * 0.62, weight: .heavy, design: .rounded)).foregroundStyle(.white)
            .frame(width: size, height: size).background(blue, in: RoundedRectangle(cornerRadius: size * 0.28, style: .continuous))
    }
}
