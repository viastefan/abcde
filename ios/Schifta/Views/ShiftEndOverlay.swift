import SwiftUI

struct EndCeremony: Equatable, Identifiable {
    let id = UUID()
    var satz: String
    var duration: String
    var place: String?
    var done = false
}

/// Schichtende wie im Web: die Iris prüft kurz (Zeit, Standort, Protokoll), dann Siegel,
/// „Schicht beendet" und ein anerkennender Satz. Kurz gehalten (~3 s), Tipp schließt.
struct ShiftEndOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: EndCeremony
    @State private var step = 0
    @State private var finished = false
    @State private var checkTrim: CGFloat = 0
    @State private var minTimePassed = false

    private var steps: [String] { [T("Zeiten werden geprüft"), T("Standort wird abgeglichen"), T("Protokoll wird gesichert")] }

    var body: some View {
        ZStack {
            Rectangle().fill(.ultraThinMaterial).overlay(Color.black.opacity(0.35)).ignoresSafeArea()
            VStack(spacing: 22) {
                ZStack {
                    IrisOrb(size: 120).opacity(finished ? 0.25 : 1).scaleEffect(finished ? 0.8 : 1)
                    if finished {
                        Circle().fill(Palette.live).frame(width: 84, height: 84)
                            .overlay { CheckShape().trim(from: 0, to: checkTrim).stroke(.white, style: StrokeStyle(lineWidth: 6, lineCap: .round, lineJoin: .round)).frame(width: 36, height: 28) }
                            .transition(.scale.combined(with: .opacity))
                    }
                }
                .frame(height: 130)

                if finished {
                    VStack(spacing: 10) {
                        Text(T("Schicht beendet")).font(.system(size: 30, weight: .heavy)).tracking(-0.7).foregroundStyle(Palette.ink)
                        Text(ceremony.satz).font(Typo.body).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                        Text(ceremony.place.map { T("%@ gearbeitet, %@.", ceremony.duration, $0) } ?? T("%@ gearbeitet.", ceremony.duration))
                            .font(Typo.strong).foregroundStyle(Palette.ink)
                        Label(T("Fälschungssicher im Protokoll gesichert"), systemImage: "lock.fill")
                            .font(Typo.small.weight(.semibold)).foregroundStyle(Palette.soft)
                            .padding(.horizontal, 14).padding(.vertical, 8).background(Palette.fill, in: Capsule())
                            .padding(.top, 4)
                    }
                    .transition(.opacity.combined(with: .move(edge: .bottom)))
                } else {
                    VStack(alignment: .leading, spacing: 12) {
                        ForEach(Array(steps.enumerated()), id: \.offset) { i, text in
                            if i <= step {
                                HStack(spacing: 10) {
                                    Image(systemName: i < step ? "checkmark.circle.fill" : "circle.dotted")
                                        .foregroundStyle(i < step ? Palette.live : Palette.faint)
                                        .symbolEffect(.pulse, isActive: i == step)
                                    Text(text).font(Typo.strong).foregroundStyle(i < step ? Palette.ink : Palette.soft)
                                }
                                .transition(.opacity.combined(with: .move(edge: .bottom)))
                            }
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .center)
                }
            }
            .padding(30)
            .frame(maxWidth: 360)
            .background(Palette.paper, in: RoundedRectangle(cornerRadius: 34, style: .continuous))
            .shadow(color: .black.opacity(0.25), radius: 30, y: 12)
            .padding(24)
        }
        .contentShape(Rectangle())
        .onTapGesture { if finished { close() } }
        .sensoryFeedback(.success, trigger: finished)
        .task { await run() }
        .onChange(of: ceremony.done) { _, _ in Task { await tryFinish() } }
    }

    private func close() { withAnimation(.schifta) { state.endCeremony = nil } }

    private func run() async {
        for i in 1...2 {
            try? await Task.sleep(nanoseconds: 650_000_000)
            withAnimation(.schifta) { step = i }
        }
        try? await Task.sleep(nanoseconds: 650_000_000)
        minTimePassed = true
        await tryFinish()
    }

    private func tryFinish() async {
        guard minTimePassed, ceremony.done, !finished else { return }
        withAnimation(.schifta) { step = 3; finished = true }
        withAnimation(.easeOut(duration: 0.5).delay(0.15)) { checkTrim = 1 }
        try? await Task.sleep(nanoseconds: 3_600_000_000)
        if state.endCeremony?.id == ceremony.id { close() }
    }
}

private struct CheckShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.midY + 2))
        p.addLine(to: CGPoint(x: r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
    }
}
