import SwiftUI

struct EndCeremony: Equatable, Identifiable {
    let id = UUID()
    var satz: String
    var duration: String
    var place: String?
    var done = false
    /// Ohne Netz beendet: liegt auf dem iPhone und geht raus, sobald es geht.
    var offline = false
    var seal: ProtocolSeal? = nil
    /// Verdienst dieser Schicht, sobald der Server ihn aus dem vereinbarten Stundenlohn gerechnet hat.
    var wage: Double? = nil
}

/// Schichtende: dieselbe Karte in der Mitte wie „Schicht beenden", nur mit Haken (Stefan, 31.12.2026, 23:09: „hat alles Nello und sieht Kacke
/// aus"). Kein Nello, keine blaue Taste, kein ganzer Bildschirm. Der Haken zeichnet sich, sobald der Server gesichert hat; die Karte schließt
/// von selbst. Gleich wie `ShiftEndOverlay.tsx` im Web.
struct ShiftEndOverlay: View {
    @EnvironmentObject private var state: AppState
    @Environment(\.accessibilityReduceMotion) private var calm
    let ceremony: EndCeremony
    @State private var open = false
    @State private var landed = false

    var body: some View {
        ZStack {
            Color.black.opacity(open ? 0.34 : 0).ignoresSafeArea().contentShape(Rectangle()).onTapGesture { if landed { close() } }.accessibilityHidden(true)
            card
                .padding(20).frame(maxWidth: 342)
                .background { RoundedRectangle(cornerRadius: 38, style: .continuous).fill(Palette.popup) }
                .modifier(GlassSurface(shape: RoundedRectangle(cornerRadius: 38, style: .continuous)))
                .shadow(color: .black.opacity(0.18), radius: 34, y: 14)
                .padding(.horizontal, 24)
                .scaleEffect(open || calm ? 1 : 1.08).opacity(open ? 1 : 0)
                .accessibilityElement(children: .contain).accessibilityAddTraits(.isModal).accessibilityAction(.escape) { close() }
        }
        .onAppear { withAnimation(calm ? .easeOut(duration: 0.18) : .spring(response: 0.36, dampingFraction: 0.82)) { open = true } }
        .task(id: ceremony.done) { if ceremony.done { await land() } }
        .task { await walk() }
    }

    private var card: some View {
        VStack(spacing: 0) {
            // Solange gesichert wird, steht oben das Objekt, darunter, was gerade geschieht (Stefan, 02.01.2027: „Ladebildschirm nach
            // Schicht beenden erheblich verbessern"). Danach zeichnet sich an derselben Stelle der Haken.
            ZStack {
                if landed { SealMark(size: 78, checkAt: 1).transition(.opacity.combined(with: .scale(scale: 0.86))) }
                else if let p = ceremony.place, !p.isEmpty { SitePhotoBadge(name: p, size: 64).transition(.opacity.combined(with: .scale(scale: 0.86))) }
                else { ProgressView().controlSize(.large).tint(Palette.soft) }
            }
            .frame(height: 66).padding(.top, 8)
            Text(landed ? T("Schicht beendet") : T("Schicht wird beendet")).font(.pt(21, .bold)).tracking(-0.4).foregroundStyle(Palette.ink).padding(.top, 12)
                .contentTransition(.opacity).accessibilityAddTraits(.isHeader)
            Text((ceremony.place ?? "").isEmpty ? T("Ohne Objekt") : ceremony.place ?? "").font(.pt(16, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.75).padding(.top, 2)
            Text(ceremony.duration).font(.pt(44, .heavy)).tracking(-1.6).foregroundStyle(Palette.ink).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).padding(.top, 14)
            if let w = ceremony.wage {
                Text(T("%@ brutto verdient", Fmt.euro(w))).font(.pt(16, .semibold)).foregroundStyle(Palette.ink).monospacedDigit().padding(.top, 6)
                    .transition(.opacity.combined(with: .offset(y: 8)))
            }
            if !landed {
                HStack(spacing: 9) {
                    ProgressView().controlSize(.small).tint(Palette.soft)
                    Text(steps[min(step, steps.count - 1)]).font(.pt(15, .medium)).foregroundStyle(Palette.soft).lineLimit(1).minimumScaleFactor(0.85)
                        .id(step).transition(.opacity.combined(with: .offset(y: 6)))
                }
                .frame(height: 24).padding(.top, 14).padding(.bottom, 4).transition(.opacity)
                .accessibilityElement(children: .ignore).accessibilityLabel(T("Schicht wird beendet"))
            }
            if landed {
                VStack(spacing: 3) {
                    Text(ceremony.offline ? T("Geht raus, sobald du wieder Netz hast.") : ceremony.satz).font(.pt(15, .medium)).foregroundStyle(Palette.soft)
                    if let s = ceremony.seal {
                        Text(T("Im Protokoll gesichert") + ", " + T("Eintrag %d", s.no)).font(.pt(14, .medium)).foregroundStyle(Palette.soft)
                            .accessibilityHint(T("Prüfsumme") + " " + s.checksum)
                    }
                }
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true).padding(.top, 12).transition(.opacity)
                Button { Haptics.tap(); close() } label: {
                    Text(T("Feierabend")).font(.pt(17, .semibold)).foregroundStyle(Palette.ink)
                        .frame(maxWidth: .infinity, minHeight: 50).background(Palette.popupKey, in: Capsule()).contentShape(Capsule())
                }
                .buttonStyle(PressStyle()).padding(.top, 20).transition(.opacity)
            }
        }
        .frame(maxWidth: .infinity)
        .animation(.spring(response: 0.42, dampingFraction: 0.86), value: ceremony.wage)
    }

    /// Was der Server beim Ende der Reihe nach tut. Die Zeile wechselt ruhig, bis er fertig ist.
    private var steps: [String] { [T("Zeit wird gesichert"), T("Ort wird geprüft"), T("Protokoll wird geschrieben")] }
    @State private var step = 0
    private func walk() async {
        while !landed, !Task.isCancelled, step < steps.count - 1 {
            try? await Task.sleep(for: .milliseconds(850))
            if landed || Task.isCancelled { return }
            withAnimation(.easeInOut(duration: 0.25)) { step += 1 }
        }
    }

    private func land() async {
        // Mindestens ein kurzer Moment, damit die Karte nicht flackert.
        try? await Task.sleep(for: .milliseconds(380))
        withAnimation(.spring(response: 0.42, dampingFraction: 0.86)) { landed = true }
        Haptics.notify(.success)
        try? await Task.sleep(for: .seconds(ceremony.wage == nil ? 7 : 10))
        if !Task.isCancelled { close() }
    }

    private func close() {
        guard open else { return }
        withAnimation(.easeOut(duration: 0.2)) { open = false }
        Task { @MainActor in
            try? await Task.sleep(for: .milliseconds(210))
            if state.endCeremony?.id == ceremony.id { state.endCeremony = nil }
        }
    }
}

struct TaskCeremony: Equatable, Identifiable {
    let id = UUID()
    var title: String
    var site: String?
    var areas: Int
    /// nil, solange gespeichert wird; danach, wie viele Leitungen Bescheid bekommen haben.
    var told: Int?
}

/// Aufgabe erledigt (Stefan, 15.12.2026, 22:00 Uhr): derselbe Bildschirm wie beim Schichtende,
/// derselbe Haken, nur schneller und ohne Taste. Rund zwei Sekunden, Tipp schließt sofort.
struct TaskDoneOverlay: View {
    @EnvironmentObject private var state: AppState
    let ceremony: TaskCeremony
    @State private var finished = false
    @State private var checkAt: Double?
    @State private var landed = false
    @State private var shown = 0

    var body: some View {
        ZStack {
            Rectangle().fill(.regularMaterial).overlay(Palette.paper.opacity(0.45)).ignoresSafeArea()
            VStack(spacing: 22) {
                SealMark(size: 104, checkAt: checkAt)
                if landed { result }
            }
            .animation(.spring(response: 0.5, dampingFraction: 0.86), value: landed)
            .padding(.horizontal, Metrics.pagePadding)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .center)
        }
        .contentShape(Rectangle())
        .onTapGesture { if landed { close() } }
        .task { if ceremony.told != nil { await finish() } }
        .onChange(of: ceremony.told) { _, t in if t != nil { Task { await finish() } } }
    }

    private var result: some View {
        VStack(spacing: 0) {
            LetterRise(text: (ceremony.told ?? 0) > 0 ? T("Abgegeben") : T("Aufgabe erledigt"), size: 30)
            Text((ceremony.told ?? 0) > 0 ? T("Bei der Leitung angekommen, sie nimmt sie jetzt ab.") : T("Alles ist gespeichert."))
                .font(.pt(17, .medium)).foregroundStyle(Palette.soft).multilineTextAlignment(.center)
                .padding(.top, 6).modifier(Rise(on: shown > 0))
            HStack(spacing: 14) {
                if let p = ceremony.site, !p.isEmpty { SitePhotoBadge(name: p, size: 46) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(ceremony.title).font(.pt(17, .bold)).foregroundStyle(Palette.ink).lineLimit(2)
                    if let p = ceremony.site, !p.isEmpty { Text(p).font(Typo.small).foregroundStyle(Palette.soft).lineLimit(1) }
                }
                .layoutPriority(1)
                Spacer(minLength: 8)
                Text(verbatim: "\(ceremony.areas)/\(ceremony.areas)").font(.pt(20, .heavy)).foregroundStyle(Palette.live).fixedSize()
            }
            .padding(.leading, 14).padding(.trailing, 18).padding(.vertical, 14)
            .cardGround(30)
            .padding(.top, 20).modifier(Rise(on: shown > 1))
        }
    }

    private func close() { withAnimation(.easeOut(duration: 0.22)) { if state.taskCeremony?.id == ceremony.id { state.taskCeremony = nil } } }

    private func finish() async {
        guard !finished else { return }
        finished = true
        checkAt = Date.timeIntervalSinceReferenceDate
        for i in 0..<5 {
            Haptics.tick(0.4 + 0.12 * CGFloat(i))
            try? await Task.sleep(nanoseconds: 110_000_000)
        }
        Haptics.notify(.success)
        landed = true
        for i in 1...2 {
            try? await Task.sleep(nanoseconds: 80_000_000)
            withAnimation(.spring(response: 0.32, dampingFraction: 0.84)) { shown = i }
        }
        try? await Task.sleep(nanoseconds: 1_500_000_000)
        close()
    }
}

/// Der eine Haken der App: grün, von links nach rechts gezeichnet, nie in einem Kreis und ohne Nello (Stefan, 31.12.2026, 23:09).
/// Solange noch gespeichert wird, dreht sich der Ladekreis des Systems.
struct SealMark: View {
    var size: CGFloat = 104
    let checkAt: Double?
    var waits = true
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var drawn: CGFloat = 0
    var body: some View {
        ZStack {
            if checkAt != nil {
                CheckShape().trim(from: 0, to: drawn).stroke(Palette.go, style: StrokeStyle(lineWidth: size * 0.12, lineCap: .round, lineJoin: .round))
                    .frame(width: size * 0.74, height: size * 0.54)
            } else if waits { ProgressView().controlSize(.large).tint(Palette.soft) }
        }
        .frame(width: size, height: size * 0.7).allowsHitTesting(false).accessibilityHidden(true)
        .task(id: checkAt) { if checkAt != nil { withAnimation(calm ? nil : .easeOut(duration: 0.42)) { drawn = 1 } } }
    }
}

/// Weich von unten einblenden.
private struct Rise: ViewModifier {
    let on: Bool
    func body(content: Content) -> some View { content.opacity(on ? 1 : 0).offset(y: on ? 0 : 16) }
}

/// Überschrift, deren Buchstaben nacheinander scharf werden.
private struct LetterRise: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let text: String
    let size: CGFloat
    @State private var on = false

    var body: some View {
        HStack(spacing: 0) {
            ForEach(Array(text.enumerated()), id: \.offset) { i, c in
                Text(String(c)).font(.fixed(size, .semibold)).foregroundStyle(Palette.ink)
                    .opacity(on ? 1 : 0).blur(radius: on || reduceMotion ? 0 : 7).offset(y: on || reduceMotion ? 0 : 18)
                    .animation(.spring(response: 0.46, dampingFraction: 0.78).delay(Double(i) * 0.026), value: on)
            }
        }
        .kerning(-0.8)
        .lineLimit(1).minimumScaleFactor(0.92)
        .accessibilityElement(children: .ignore).accessibilityLabel(text)
        .onAppear { on = true }
    }
}

private struct CheckShape: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.minX, y: r.minY + r.height * 0.55))
        p.addLine(to: CGPoint(x: r.minX + r.width * 0.36, y: r.maxY))
        p.addLine(to: CGPoint(x: r.maxX, y: r.minY))
        return p
    }
}

/// Derselbe Haken als Bild auf einer Seite: er zeichnet sich kurz nach dem Erscheinen.
struct SealCheck: View {
    var size: CGFloat = 200
    @State private var at: Double?
    var body: some View {
        SealMark(size: size * 0.56, checkAt: at, waits: false)
            .frame(width: size, height: size)
            .task { try? await Task.sleep(for: .milliseconds(380)); at = Date.timeIntervalSinceReferenceDate }
    }
}
