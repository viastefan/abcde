import SwiftUI

/// Was ohne Netz getippt wurde und noch raus muss (OfflineStamps.swift): eine ruhige Zeile unter der Schicht. Sie verschwindet von selbst,
/// sobald alles angekommen ist. Mehr braucht es nicht: die Zeit läuft schon richtig, verloren geht nichts.
struct WaitingRow: View {
    @EnvironmentObject private var state: AppState

    private var line: String {
        let last = state.waiting.suffix(2).map(\.line)
        let more = state.waiting.count - last.count
        return ((more > 0 ? ["+\(more)"] : []) + last).joined(separator: ", ")
    }

    var body: some View {
        HStack(spacing: 13) {
            Image(systemName: "wifi.slash").font(.mark(19, .semibold)).foregroundStyle(Palette.ink).frame(width: 30)
            VStack(alignment: .leading, spacing: 1) {
                Text(T("Wartet auf Netz")).font(Typo.strong).foregroundStyle(Palette.ink)
                Text(line).font(Typo.small).foregroundStyle(Palette.soft).monospacedDigit()
            }
            .lineLimit(1).minimumScaleFactor(0.85)
            .accessibilityElement(children: .combine)
            Spacer(minLength: 8)
            Button { Haptics.tap(); Task { await state.sendWaiting() } } label: {
                Group { if state.sending { ProgressView() } else { Text(T("Senden")).font(.pt(15, .semibold)).foregroundStyle(Palette.ink) } }
                    .padding(.horizontal, 16).frame(minWidth: 84, minHeight: 38).background(Palette.fill, in: Capsule()).contentShape(Capsule())
            }
            .buttonStyle(PressStyle()).disabled(state.sending)
        }
        .padding(.leading, 16).padding(.trailing, 12).padding(.vertical, 12)
        .frame(maxWidth: .infinity, alignment: .leading)
        .cardGround(28)
    }
}
