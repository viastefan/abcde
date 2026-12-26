import ActivityKit
import SwiftUI
import WidgetKit

@main
struct StundelloWidgets: WidgetBundle {
    var body: some Widget { ShiftLiveActivity() }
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
                .activityBackgroundTint(Color(0x0A132A).opacity(0.82))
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
            .background(Color(0x5D7A98), in: Capsule())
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
